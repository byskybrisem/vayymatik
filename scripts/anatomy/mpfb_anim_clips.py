import bpy, os, math
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
from bl_ext.user_default.mpfb.services.humanservice import HumanService
human = HumanService.create_human()
HumanService.add_builtin_rig(human, "default", import_weights=True)
rig = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
hm = bpy.data.objects.get("Human")
names = [b.name for b in rig.pose.bones]
print("BONES", [n for n in names if n.startswith(("spine","chest","neck","head","clav","shoulder","upperarm","lowerarm","wrist","finger","pelvis"))][:60])
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
def setrot(name, frame, x=0, y=0, z=0):
    b = rig.pose.bones.get(name)
    if b is None: return False
    b.rotation_mode = "XYZ"
    b.rotation_euler = (math.radians(x), math.radians(y), math.radians(z))
    b.keyframe_insert("rotation_euler", frame=frame)
    return True
def make_action(label, keys):
    rig.animation_data_create()
    act = bpy.data.actions.new(label)
    rig.animation_data.action = act
    for frame, pose in keys:
        for bone, (x, y, z) in pose.items():
            setrot(bone, frame, x, y, z)
    rig.animation_data.action = act
    act.use_fake_user = True
    return act
bpy.ops.object.mode_set(mode="POSE")
# Clip 1: idle breathing / subtle sway, 90 frames @30fps
idle = [(1, {"spine01": (0,0,0), "shoulder01.R": (0,0,0)}),
        (45, {"spine01": (1.5,0,0.8), "shoulder01.R": (2,0,0)}),
        (90, {"spine01": (0,0,0), "shoulder01.R": (0,0,0)})]
# Clip 2: gesture — raise right arm, bend elbow, wrist, back down
gesture = [(1, {"upperarm01.R": (0,0,0), "lowerarm01.R": (0,0,0), "wrist.R": (0,0,0)}),
           (30, {"upperarm01.R": (-70,0,-10), "lowerarm01.R": (-90,0,0), "wrist.R": (-25,0,0)}),
           (60, {"upperarm01.R": (-70,0,-10), "lowerarm01.R": (-90,0,0), "wrist.R": (-25,0,0)}),
           (90, {"upperarm01.R": (0,0,0), "lowerarm01.R": (0,0,0), "wrist.R": (0,0,0)})]
bpy.context.scene.render.fps = 30
bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, 90
a1 = make_action("idle", idle)
a2 = make_action("gesture_right_arm", gesture)
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True); hm.select_set(True); bpy.context.view_layer.objects.active = rig
out = os.path.join(os.getcwd(), "out", "human_anim.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_skins=True,
    export_animations=True, export_animation_mode="ACTIONS", export_frame_range=False, export_force_sampling=True)
print("EXPORTED", os.path.getsize(out))
