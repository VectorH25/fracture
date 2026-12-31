import os
st = os.environ.get('STYLE', 'A'); d = '/home/claude/pont1/'
src = open(d + 'parts_head.py').read() + '\n'
mid = open(d + 'parts_mid.py').read()
src += 'def roof_z(y):\n    return H + ROOFUP + RISE * (1 - abs(y) / SP)\n'
src += open(d + 'parts_common_win.py').read() + '\n' + open(d + 'parts_common_ita.py').read() + '\n' + open(d + f'parts_facade{st}.py').read() + '\n' + mid + '\n' + open(d + f'parts_toit{st}.py').read() + '\n' + open(d + 'parts_tail.py').read()
src = src.replace("bpy.ops.wm.save_as_mainfile(filepath='/home/claude/pont1/pont1.blend')", "bpy.ops.wm.save_as_mainfile(filepath=OUT.replace('.glb', '.blend'))")
exec(compile(src, 'build2', 'exec'))
