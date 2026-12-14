import { env as workerEnv } from 'cloudflare:workers';
import { createFileRoute } from '@tanstack/react-router';
import { jobsApi } from '~/core.server';
import { checkYirBalanceForModel } from '~/lib/yir-balance';
import models from '../../../../site.models';

async function guardYirBalance(request: Request): Promise<Response | null> {
  const env = workerEnv as unknown as { DB: D1Database; UPSTREAM_MOCK?: string };
  let modelId: string | undefined;
  try {
    const body = (await request.clone().json()) as { modelId?: string };
    modelId = body?.modelId;
  } catch {
    return null;
  }
  const model = models.find((m) => m.id === modelId);
  if (!model || model.upstream !== 'yir') return null;
  const required = Number(model.maxCost ?? '1.00') || 1.0;
  const check = await checkYirBalanceForModel(env, required);
  if (check.ok) return null;
  return Response.json(
    {
      error: {
        code: 'service_busy',
        message: 'Our video queue is busy right now. Please try again in a few minutes.',
      },
    },
    { status: 503 },
  );
}

export const Route = createFileRoute('/api/jobs/')({
  server: {
    handlers: {
      GET: ({ request }) => jobsApi.list(request),
      POST: async ({ request }) => (await guardYirBalance(request)) ?? jobsApi.create(request),
    },
  },
});
