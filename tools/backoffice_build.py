"""백오피스 시안 한 장짜리 만들기: backoffice/part1.html + data.js + app.js → dist/safetycam-backoffice.html"""
import pathlib
R = pathlib.Path(__file__).resolve().parent.parent / 'backoffice'
out = (R / 'part1.html').read_text(encoding='utf-8') + '\n<script>\n' + (R / 'data.js').read_text(encoding='utf-8') + '\n' + (R / 'app.js').read_text(encoding='utf-8') + '\n</script>\n'
d = R.parent / 'dist' / 'safetycam-backoffice.html'
d.write_text(out, encoding='utf-8')
print('built', d, len(out) // 1024, 'KB')
