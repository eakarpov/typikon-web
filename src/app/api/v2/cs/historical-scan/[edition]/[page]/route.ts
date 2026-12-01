import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';

export async function GET(
    _request: Request,
    context: { params: Promise<{ edition: string; page: string }> },
): Promise<Response> {
    const { edition, page } = await context.params;
    const directory = process.env.CS_HISTORICAL_SCAN_DIRECTORY;
    if (!directory || !/^[a-f0-9]{64}$/u.test(edition) || !/^[1-9][0-9]{0,3}$/u.test(page)) {
        return new Response(null, { status: 404 });
    }
    try {
        const image = await readFile(join(directory, edition, page + '.jpg'));
        return new Response(new Uint8Array(image), {
            headers: {
                'Content-Type': 'image/jpeg',
                'Cache-Control': 'public, max-age=31536000, immutable',
                'X-Content-Type-Options': 'nosniff',
            },
        });
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return new Response(null, { status: 404 });
        throw error;
    }
}
