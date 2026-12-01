import { NextRequest } from 'next/server';
import { jsonError, jsonOk } from '../../../../lib/api-utils.ts';
import { testFbrConnection } from '../../../../lib/fbr.ts';
import type { FbrMode } from '../../../../lib/types.ts';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      mode?: FbrMode;
      posId?: string;
      token?: string;
      sendSampleSandboxInvoice?: boolean;
    };

    const mode: FbrMode =
      body.mode === 'SANDBOX' || body.mode === 'PRODUCTION' ? body.mode : 'MOCK';
    const result = await testFbrConnection({
      mode,
      posId: String(body.posId ?? ''),
      token: String(body.token ?? ''),
      sendSampleSandboxInvoice: Boolean(body.sendSampleSandboxInvoice),
    });
    return jsonOk(result);
  } catch (err) {
    return jsonError(err, 500);
  }
}
