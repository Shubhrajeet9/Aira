"""Songs that are on YouTube Music only as videos must be found, without videos
taking the place of real songs.   python search_checks.py"""
import sys
sys.path.insert(0, '.deps')
from ytcatalog import with_videos


def item(title, artist, plays=None):
    return dict(title=title, artists=[dict(name=a) for a in artist.split(', ')], views=plays)


def first(q, tracks, clips):
    return with_videos(q, tracks, clips)[0]


original = item('Pasoori', 'Shae Gill, Ali Sethi', '1B')
lofi = item('Pasoori (Lofi Mix)', 'Unico Vibe A1', '3.6K')
assert first('Pasoori', [lofi], [original]) is original, 'the original comes before a small cover'
karaoke = item('Pasoori Karaoke', 'Somebody', '1B')
assert first('Pasoori', [lofi], [karaoke]) is lofi, 'karaoke never comes first'
assert first('Pasoori karaoke', [lofi], [karaoke]) is karaoke, 'unless asked for'

song = item('Kesariya (From "Brahmastra")', 'Arijit Singh', '999M')
clip = item('Kesariya - Full Video | Arijit Singh', 'Sony Music India', '20B')
assert with_videos('Kesariya', [song], [clip]) == [song], 'the music video of a listed song is left out'

other = item('Pasoori', 'Violin Music', '5M')
assert other in with_videos('Pasoori', [item('Pasoori', 'Salman Music', '6M')], [other]), 'a shared word is not the same singer'

wrong = item('Fitrat', 'Kaifi Khalil, Tulsi Kumar', '2M')
right = item('Kahani Suno', 'kaifi khalil', '779M')
assert first('Kahani Suno Kaifi Khalil', [wrong], [right]) is right, 'a match comes before another song'
assert first('Kahani Suno Kaifi Khalil', [wrong], [item('Kahani Suno', 'kaifi khalil', '4K')]) is wrong, 'not an unknown upload'
assert first('Pasoori', [item('Pasoori', 'Someone')], [original])['views'] is None, 'unknown plays: keep the song'
assert with_videos('Pasoori', [], [original]) == [original] and with_videos('Pasoori', [lofi], []) == [lofi]
print('ok   originals found as videos, songs keep their place')
