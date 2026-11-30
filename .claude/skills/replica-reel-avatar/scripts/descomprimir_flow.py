"""Descomprime los .zip que bajan los ayudantes del navegador (descargarVideos / descargarImagenes) y deja
cada toma como <MARCA>_a.mp4, <MARCA>_b.mp4 ... en la carpeta de salida.
Uso: python3 descomprimir_flow.py carpeta_salida archivo1.zip [archivo2.zip ...]"""
import zipfile,io,re,os,sys
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
for zf in sys.argv[2:]:
    z=zipfile.ZipFile(zf)
    for n in z.namelist():
        base,ext=os.path.splitext(n); data=z.read(n)
        if ext=='.zip':
            iz=zipfile.ZipFile(io.BytesIO(data))
            for j,x in enumerate(sorted(i for i in iz.namelist() if re.search(r'\.(mp4|jpg|png|webp)$',i))):
                e=os.path.splitext(x)[1]; open(f'{out}/{base}_{"abcd"[j]}{e}','wb').write(iz.read(x))
        else:
            open(f'{out}/{n}','wb').write(data)
print(len(os.listdir(out)),'archivos en',out)
