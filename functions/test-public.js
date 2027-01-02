/**
 * Test public function to verify deployment
 */

export async function onRequest({ request, env }) {
    return new Response(JSON.stringify({
        message: 'Public test function works!',
        timestamp: new Date().toISOString(),
        path: new URL(request.url).pathname
    }), {
        status: 200,
        headers: {
            'Content-Type': 'application/json',
            'X-Test-Function': 'test-public'
        }
    });
}