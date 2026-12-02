import bpy, os, bmesh
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
from bl_ext.user_default.mpfb.services.humanservice import HumanService
REMOVE = {"HelperGeometry","JointCubes","helper-skirt","helper-tights","helper-hair","helper-genital"}
human = HumanService.create_human()
HumanService.add_builtin_rig(human, "default", import_weights=True)
for o in list(bpy.data.objects):
    if o.name not in ("Human", "Human.rig"): bpy.data.objects.remove(o, do_unlink=True)
hm = bpy.data.objects["Human"]; rig = bpy.data.objects["Human.rig"]
rm_idx = {g.index for g in hm.vertex_groups if g.name in REMOVE}
bm = bmesh.new(); bm.from_mesh(hm.data)
dl = bm.verts.layers.deform.verify()
kill = [v for v in bm.verts if any(v[dl].get(i,0)>0 for i in rm_idx)]
body_only = [v for v in kill]
print("REMOVE_VERTS", len(kill), "of", len(bm.verts))
bmesh.ops.delete(bm, geom=kill, context="VERTS")
bm.to_mesh(hm.data); bm.free()
# neutral skin material
mat = bpy.data.materials.new("Skin_Neutral"); mat.use_nodes = True
bsdf = mat.node_tree.nodes.get("Principled BSDF"); bsdf.inputs["Base Color"].default_value = (0.62, 0.47, 0.38, 1.0)
bsdf.inputs["Roughness"].default_value = 0.55
hm.data.materials.clear(); hm.data.materials.append(mat)
print("VERTS_AFTER", len(hm.data.vertices))
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True); hm.select_set(True); bpy.context.view_layer.objects.active = rig
out = os.path.join(os.getcwd(), "out", "human_clean_rig.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_skins=True,
    export_animations=False, export_apply=False, export_materials="EXPORT")
print("EXPORTED", os.path.getsize(out))
