import io,tarfile,zipfile,sys
for name in sys.argv[1:] or ['english']:
 source='voice' if name=='english' else name
 with zipfile.ZipFile(source+'-model.zip') as z,tarfile.open('public/'+name+'.tar.gz','w:gz',compresslevel=2) as out:
  folders=set()
  for item in z.infolist():
   if item.is_dir():continue
   dest='model/'+item.filename.split('/',1)[1]
   parts=dest.split('/')
   for i in range(1,len(parts)):
    folder='/'.join(parts[:i])
    if folder in folders:continue
    folders.add(folder)
    d=tarfile.TarInfo(folder);d.type=tarfile.DIRTYPE;d.mode=0o755;out.addfile(d)
   t=tarfile.TarInfo(dest);t.size=item.file_size
   out.addfile(t,io.BytesIO(z.read(item)))
  print(name,folders)
