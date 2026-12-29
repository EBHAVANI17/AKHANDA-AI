The 3D people and foods in `public/people` are our own models, made with Blender's Python package (`pip install bpy pillow`, Python 3.13).

```
mkdir fin
for who in gym women senior youth; do python people.py $who fin 640 32 -28,-21,-14,-7,0,7,14,21,28; done
python foods.py fin 256 40
python strip.py
```

`people.py` takes: person (`gym`, `women`, `senior`, `youth`), output folder, size, samples, and nine head angles.
