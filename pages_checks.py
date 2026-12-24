"""A new version of ARIA must reach browsers that saved the old one, even when
its page has the same date and size, as on Vercel.   python pages_checks.py"""
import asyncio, os, tempfile
from server import Pages


async def get(app, tag=None):
    sent = []
    async def send(message): sent.append(message)
    async def receive(): return {'type': 'http.request', 'body': b'', 'more_body': False}
    headers = [(b'if-none-match', tag)] if tag else []
    await app({'type': 'http', 'asgi': {'spec_version': '2.4'}, 'method': 'GET', 'path': '/', 'root_path': '', 'query_string': b'', 'headers': headers}, receive, send)
    return sent[0]['status'], dict(sent[0]['headers'])[b'etag'], b''.join(m.get('body', b'') for m in sent[1:])


async def main():
    with tempfile.TemporaryDirectory() as folder:
        page, app = os.path.join(folder, 'index.html'), Pages(directory=folder, html=True)
        def publish(text, date):
            with open(page, 'w') as file: file.write(text)
            os.utime(page, (date, date))
        publish('version one', 1540000000)
        status, old, body = await get(app)
        assert (status, body) == (200, b'version one')
        assert (await get(app, old))[0] == 304, 'an unchanged page is not sent again'
        # Vercel starts a new server for each version, so nothing is remembered.
        import server; server._tag.cache_clear()
        publish('version two', 1540000000)
        status, new, body = await get(app, old)
        assert (status, body) == (200, b'version two') and new != old, 'the new page is sent'
    print('ok   a new page replaces a saved one of the same date and size')

asyncio.run(main())
