import sys
sys.path.insert(0,'.deps')
from discovery import rank,context
from online import tracks
from unittest.mock import patch

ref=dict(title='Perfect',artist='Ed Sheeran',duration=264,genre='Pop',video='test1234567')
songs=[dict(id=str(i),artist='Uploader',duration=t,title=title) for i,(title,t) in enumerate([
    ('Ed Sheeran - Perfect (Cover)',264),('Perfect - Ed Sheeran',262),
    ('Perfect - Ed Sheeran',318),('Perfect',264),('Perfect - Ed Sheeran',263)])]
hits=rank('Perfect Ed Sheeran',songs,[ref])
assert hits[0]['catalogArtist']=='Ed Sheeran' and hits[0]['artist']=='Uploader'
assert len([a for a in hits if a.get('video')])==1
assert all(not a.get('video') for a in hits if 'Cover' in a['title'] or a['duration']==318 or a['title']=='Perfect')
assert not rank('Kesariya Arijit Singh',[dict(id='x',artist='Arijit Singh',title='Ve Maahi Kesari',duration=230)],[])
assert not context('xyzqzy8294',[ref])
assert not tracks([dict(id='xyz',is_streamable=False),dict(id='xyz',is_streamable=True,is_stream_gated=True)])
print('Catalog mismatch, uploader attribution, deduplication, versions and availability passed')
