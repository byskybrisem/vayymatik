import bpy, os
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.objectservice import ObjectService
OUT = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "out")
human = HumanService.create_human()
HumanService.add_builtin_rig(human, "default", import_weights=True)
rig = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
mesh = [o for o in bpy.data.objects if o.type == "MESH" and o.parent == rig or o.name == "Human"]
hm = bpy.data.objects.get("Human")
print("STATS verts", len(hm.data.vertices), "tris", sum(len(p.vertices)-2 for p in hm.data.polygons), "bones", len(rig.data.bones), "vgroups", len(hm.vertex_groups))
print("MATERIALS", [m.name for m in hm.data.materials])
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True); hm.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "human_default_rig.glb"), export_format="GLB",
    use_selection=True, export_skins=True, export_animations=True, export_apply=False)
print("EXPORTED", os.path.getsize(os.path.join(OUT, "human_default_rig.glb")))
