"""Generate the prototype's original fictional sporting props with Blender.

Blender coordinates: barrel points -Y, Z up. glTF export: barrel +Z, Y up.
No external meshes/textures. These are decorative game props, not weapon plans.
"""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

arguments = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
parser = argparse.ArgumentParser()
parser.add_argument('--output', required=True)
parser.add_argument('--only', default='')
args = parser.parse_args(arguments)
OUT = Path(args.output).resolve()
OUT.mkdir(parents=True, exist_ok=True)


def material(name, rgb, metallic=0, roughness=.45, alpha=1):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*rgb, alpha)
    p.inputs['Metallic'].default_value = metallic
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Alpha'].default_value = alpha
    m.diffuse_color = (*rgb, alpha)
    if alpha < 1:
        m.surface_render_method = 'DITHERED'
    return m


M = {
    'metal': material('Graphite | brushed sporting metal', (.045, .054, .064), .82, .3),
    'steel': material('Satin stainless details', (.31, .35, .39), .9, .27),
    'wood': material('Warm walnut', (.24, .073, .027), .0, .36),
    'wood_hi': material('Walnut edge grain', (.39, .145, .052), .0, .4),
    'rubber': material('Soft matte contact pads', (.018, .022, .025), .0, .85),
    'brass': material('Warm brass', (.64, .35, .105), .78, .28),
    'olive': material('Olive enamel', (.18, .22, .115), .28, .4),
    'sand': material('Desert sand enamel', (.48, .37, .22), .3, .42),
    'bronze': material('Bronze optic', (.31, .19, .1), .75, .29),
    'glass': material('Blue coated optical glass', (.065, .19, .24), .28, .12, .68),
    'red': material('Target latch painted crimson', (.57, .045, .027), .12, .35),
    'plank': material('Honey oak platform', (.38, .195, .075), .0, .55),
    'plank_hi': material('Honey oak light edge', (.52, .30, .11), .0, .5),
}


def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)


def finish(obj, name, mat, bevel=0):
    obj.name = name
    if obj.type == 'MESH':
        layer=obj.data.uv_layers.active or obj.data.uv_layers.new(name='Prop UV')
        for poly in obj.data.polygons:
            normal=poly.normal
            axis=max(range(3),key=lambda i:abs(normal[i])); uv_axes=([1,2] if axis==0 else [0,2] if axis==1 else [0,1])
            for loop_index in poly.loop_indices:
                v=obj.data.vertices[obj.data.loops[loop_index].vertex_index].co
                layer.data[loop_index].uv=(v[uv_axes[0]]*2,v[uv_axes[1]]*2)
    obj.data.materials.append(M[mat])
    if bevel:
        mod = obj.modifiers.new('Soft manufactured edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        normal = obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
        bpy.ops.object.modifier_apply(modifier=normal.name)
    return obj


def box(name, location, scale, mat, bevel=.006):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, bevel)


def cylinder(name, location, radius, length, mat, axis='Y', vertices=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=length, location=location)
    obj = bpy.context.object
    if axis == 'Y':
        obj.rotation_euler.x = math.pi / 2
    elif axis == 'X':
        obj.rotation_euler.y = math.pi / 2
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(obj, name, mat, min(.002, radius / 7))
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def sphere(name, location, radius, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=radius, location=location)
    obj = finish(bpy.context.object, name, mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def prism(name, yz, half_width, mat, bevel=.008):
    vertices = [(-half_width, y, z) for y, z in yz] + [(half_width, y, z) for y, z in yz]
    count = len(yz)
    faces = [tuple(range(count - 1, -1, -1)), tuple(range(count, 2 * count))]
    faces += [(i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, mat, bevel)


def tube(name, points, radius, mat):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 2
    curve.bevel_depth = radius
    curve.bevel_resolution = 2
    spline = curve.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for p, co in zip(spline.points, points):
        p.co = (*co, 1)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(M[mat])
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj.select_set(False)
    return obj



def contour(name, sections, mat, sides=16, squareness=.72):
    """Closed, rounded furniture silhouette; no functional internal geometry."""
    vertices=[]
    for y,z,width,height in sections:
        for i in range(sides):
            a=i*math.tau/sides;cx,sz=math.cos(a),math.sin(a)
            vertices.append((math.copysign(abs(cx)**squareness,cx)*width,y,z+math.copysign(abs(sz)**squareness,sz)*height))
    faces=[tuple(range(sides-1,-1,-1)),tuple((len(sections)-1)*sides+i for i in range(sides))]
    for ring in range(len(sections)-1):
        for i in range(sides):
            n=(i+1)%sides;faces.append((ring*sides+i,ring*sides+n,(ring+1)*sides+n,(ring+1)*sides+i))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vertices,[],faces);mesh.update()
    obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj);finish(obj,name,mat)
    for face in mesh.polygons:face.use_smooth=len(face.vertices)==4
    return obj


def tactile_checkering(y,z,width,mat='wood_hi'):
    # Geometry glints on diamond-cut grips; each line is just one thin quad.
    for side in [-1,1]:
        for angle in [-.60,.60]:
            for i in range(9):
                strip=box('fine_diamond_checkering',(side*width,y+(i-4)*.009,z),(.0006,.0012,.055),mat,0)
                strip.rotation_euler.x=angle


def scope(style, long=False):
    center = -.085
    length = .34 if long else .27
    housing = 'bronze' if style == 'precision' else 'metal'
    cylinder('scope_body', (0, center, .242), .029, length, housing)
    cylinder('scope_objective', (0, center - length/2 - .026, .242), .042 if long else .037, .066, housing)
    cylinder('scope_eyepiece', (0, center + length/2 + .012, .242), .035, .055, 'rubber')
    cylinder('scope_glass_front', (0, center - length/2 - .061, .242), .034 if long else .029, .002, 'glass')
    cylinder('scope_glass_rear', (0, center + length/2 + .04, .242), .027, .002, 'glass')
    for y in [center-.08, center+.075]:
        cylinder('scope_mount_ring', (0, y, .242), .032, .016, 'metal')
        box('scope_mount_foot', (0, y, .174), (.058, .036, .08), 'metal', .003)
    cylinder('scope_elevation_dial', (0, center, .282), .022, .03, 'metal', axis='Z')
    cylinder('scope_windage_dial', (.04, center, .242), .019, .026, 'metal', axis='X')
    for y in [center + length/2 - .003, center - length/2 + .035]:
        cylinder('scope_gold_detail', (0, y, .242), .031, .004, 'brass')


def gun(kind):
    reset()
    finish_stock = 'wood' if kind in ['airgun', 'sport', 'precision'] else 'olive' if kind == 'sniper' else 'sand'
    receiver_mat = 'sand' if kind == 'final' else 'metal'
    barrel_length = {'airgun':.55, 'sport':.54, 'sniper':.65, 'precision':.62, 'final':.68}[kind]
    muzzle_y = -.235 - barrel_length
    # Root grip sits near world origin. The butt extends behind +Y, muzzle toward -Y.
    cylinder('barrel', (0, -.235 - barrel_length/2, .105), .017 if kind == 'airgun' else .023, barrel_length, 'metal')
    cylinder('capsule_muzzle_rim', (0, muzzle_y-.006, .105), .022 if kind=='airgun' else .031, .035, 'steel')
    cylinder('capsule_muzzle_dark', (0, muzzle_y-.025, .105), .014 if kind=='airgun' else .020, .0015, 'rubber')
    cylinder('rounded_receiver_upper',(0,-.07,.108),.038,.33,receiver_mat,vertices=32)
    prism('machined_receiver_lower',[(-.235,.108),(-.21,.055),(.055,.055),(.10,.085),(.10,.11)],.040,receiver_mat,.005)
    for y,r in [(-.252,.029),(-.28,.026)]:cylinder('barrel_breech_step',(0,y,.105),r,.022,'steel',vertices=28)
    box('receiver_top_rail', (0, -.065, .145), (.056, .30, .014), 'metal', .002)
    for y in [-.195+i*.018 for i in range(15)]:
        box('rail_tooth', (0, y, .157), (.061, .009, .009), 'metal', .001)
    cylinder('bolt', (.045, .025, .094), .013, .11, 'steel')
    tube('bolt_handle', [(.047,.069,.096),(.087,.075,.082),(.103,.075,.052)], .006, 'steel')
    sphere('bolt_knob', (.103,.075,.045), .015, 'metal')
    prism('pistol_grip', [(.025,.06),(.09,.06),(.16,-.11),(.103,-.14),(.066,-.10)], .034, 'wood' if kind=='airgun' else 'rubber')
    tube('trigger_guard', [(0,-.09,.04),(0,-.107,-.024),(0,-.075,-.06),(0,.019,-.064),(0,.065,-.022),(0,.061,.02)], .007, 'metal')
    tube('decorative_trigger', [(0,-.018,.04),(0,-.01,-.017),(0,-.035,-.029)], .006, 'brass' if kind=='airgun' else 'steel')

    if kind in ['airgun','sport']:
        contour('sculpted_walnut_stock',[(.10,.035,.034,.048),(.17,.032,.038,.057),(.25,.012,.043,.066),(.32,-.019,.049,.083),(.43,-.039,.055,.107),(.50,-.041,.051,.121),(.515,-.040,.049,.12)],finish_stock,sides=20)
        contour('buttpad',[(.515,-.040,.050,.12),(.533,-.040,.052,.121),(.545,-.040,.049,.118)],'rubber',sides=20,squareness=.65)
        contour('rounded_walnut_fore_end',[(-.37,.038,.022,.021),(-.34,.033,.039,.030),(-.25,.026,.046,.039),(-.13,.027,.044,.036),(-.065,.038,.034,.023)],'wood',sides=20)
        tactile_checkering(-.23,.024,.046)
        tactile_checkering(.18,.018,.039)
        for x in [-.044,.044]:
            for y in [.285,.325,.365]:
                box('walnut_checkering', (x,y,-.001), (.002,.022,.025), 'wood_hi', .001)
    else:
        # Distinct adjustable chassis with open structural stock.
        contour('contoured_chassis_fore_end',[(-.438,.045,.025,.023),(-.407,.045,.046,.031),(-.16,.045,.049,.033),(-.07,.053,.041,.028)],finish_stock,sides=16,squareness=.45)
        box('chassis_rear_spine', (0,.255,.058), (.061,.30,.06), receiver_mat)
        contour('sculpted_adjustable_cheekpiece',[(.235,.115,.035,.023),(.27,.121,.049,.03),(.41,.121,.049,.03),(.46,.114,.034,.023)],'wood' if kind=='precision' else finish_stock,sides=16)
        # Keep the rubber grip clean; floating surface hatching would break the silhouette.
        cylinder('stock_support_upper', (0,.35,.046), .015,.29,'steel')
        cylinder('stock_support_lower', (0,.35,-.065), .012,.29,'steel')
        contour('contoured_shoulder_stock',[(.455,-.016,.031,.087),(.47,-.016,.048,.114),(.524,-.016,.050,.114)],finish_stock,sides=16,squareness=.52)
        contour('soft_shoulder_rubber',[(.525,-.016,.052,.111),(.545,-.016,.054,.113),(.557,-.016,.050,.107)],'rubber',sides=16,squareness=.55)
        box('capsule_cartridge', (0,-.04,-.045), (.058,.09,.095), 'metal')
        for x in [-.049,.049]:
            for y in [-.365,-.31,-.255,-.2,-.145]:
                box('chassis_vent', (x,y,.048), (.002,.03,.022), 'rubber', .001)
        # Folded/support bipod, cosmetic joints remain separate for runtime.
        cylinder('bipod_hinge', (0,-.36,.002), .019,.12,'steel',axis='X')
        for side in [-1,1]:
            a=Vector((side*.047,-.36,.0)); z=Vector((side*.12,-.47,-.25))
            mid=(a+z)/2
            bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.009,depth=(z-a).length,location=mid)
            leg=bpy.context.object
            leg.rotation_euler=(z-a).to_track_quat('Z','Y').to_euler()
            finish(leg,'bipod_leg', 'metal')
            box('bipod_rubber_foot', z, (.038,.045,.018),'rubber',.005)

    # All rifles have original cosmetic brass details.
    for y in [-.18,.048]:
        cylinder('receiver_side_screw', (.043,y,.10), .006,.003,'brass',axis='X',vertices=12)
    if kind=='airgun':
        box('open_rear_sight', (0,.03,.159), (.05,.027,.034),'metal',.003)
        box('open_front_sight', (0,muzzle_y+.055,.147), (.012,.02,.055),'metal',.002)
        # Compact reflex housing, no scope magnification.
        box('reflex_base', (0,-.07,.175), (.057,.065,.019),'metal',.003)
        tube('reflex_frame', [(-.03,-.09,.182),(-.03,-.09,.238),(0,-.09,.25),(.03,-.09,.238),(.03,-.09,.182)],.005,'metal')
    else:
        scope(kind,kind in ['sniper','precision','final'])
    # Cosmetic service fittings and tactile details; no internals are modelled.
    for side in [-1,1]:
        for y in [-.16,.045]:
            cylinder('blackened_receiver_fastener',(side*.044,y,.113),.0065,.003,'steel',axis='X',vertices=16)
            box('fastener_slot',(side*.046,y,.113),(.0015,.007,.0013),'rubber',.0003)
        cylinder('sling_swivel_pin',(side*.046,.40,-.035),.005,.009,'steel',axis='X',vertices=12)
    for y in [.495,.512,.529]:
        box('buttpad_moulded_rib',(0,y,-.052),(.087,.006,.095),'rubber',.002)
    if kind!='airgun':
        # A recessed-looking chamber plate and small protective lips.
        box('ejection_port_recess',(.043,-.018,.112),(.003,.092,.028),'rubber',.002)
        for z in [.097,.128]:box('ejection_port_edge',(.046,-.018,z),(.003,.10,.003),'steel',.001)
        length=.34 if kind in ['sniper','precision','final'] else .27
        for j in range(28):
            a=j*math.tau/28
            rib=box('eyepiece_tactile_knurl',(math.cos(a)*.035,-.085+length/2+.011,.242+math.sin(a)*.035),(.0017,.041,.0015),'metal',0)
            rib.rotation_euler.y=-a
        for side in [-1,1]:
            for y in [-.165,-.01]:
                box('split_scope_mount_clamp',(side*.035,y,.226),(.012,.036,.034),'metal',.002)
                cylinder('scope_mount_hex_screw',(side*.043,y,.235),.0042,.0027,'steel',axis='X',vertices=6)
        for j in range(16):
            a=j*math.tau/16
            notch=box('elevation_dial_knurl',(math.cos(a)*.022,-.085+math.sin(a)*.022,.284),(.002,.003,.022),'steel',0)
            notch.rotation_euler.z=a
        cylinder('muzzle_crown_outer',(0,muzzle_y-.027,.105),.024 if kind=='sport' else .032,.006,'steel',vertices=32)
        cylinder('recessed_muzzle_crown',(0,muzzle_y-.031,.105),.014 if kind=='sport' else .018,.001,'rubber',vertices=24)
        for j in range(12):
            a=j*math.tau/12
            tick=box('turret_index_mark',(math.cos(a)*.020,-.085+math.sin(a)*.020,.299),(.0015,.005,.001),'steel',.0002)
            tick.rotation_euler.z=a
        for side in [-1,1]:
            for y in [-.16,-.01,.045]:
                cylinder('mount_torx_fastener',(side*.033,y,.243),.0045,.0025,'steel',axis='X',vertices=12)
    if kind in ['sniper','precision','final']:
        for i in range(8):
            cylinder('muzzle_brake_recess',(0,muzzle_y+.009+i*.011,.106),.024,.003,'rubber',vertices=24)
        for side in [-1,1]:
            for i in range(5):
                box('chassis_finish_line',(side*.050,-.34+i*.045,.069),(.001,.024,.002),'steel',.0003)
    # Consistent root node, so assets can be positioned by parent transform.
    root=bpy.data.objects.new('KS_WEAPON_ROOT',None)
    bpy.context.collection.objects.link(root)
    for obj in list(bpy.context.scene.objects):
        if obj!=root:
            obj.parent=root
    root['family']=kind
    root['barrel_direction']='glTF +Z'
    root['root']='grip area'



def paintball_marker():
    reset()
    M['jade']=material('Q-PB satin jade ceramic',(.055,.25,.23),.28,.40)
    cylinder('marker_barrel',(0,-.335,.11),.019,.40,'metal',vertices=28)
    cylinder('marker_ported_tip',(0,-.535,.11),.023,.045,'jade',vertices=28)
    cylinder('marker_dark_muzzle',(0,-.559,.11),.012,.0015,'rubber',vertices=24)
    for i in range(7):cylinder('marker_barrel_detail',(0,-.36-i*.02,.11),.020,.003,'rubber',vertices=20)
    contour('marker_sculpted_body',[(-.17,.102,.030,.037),(-.12,.105,.044,.048),(.06,.105,.044,.048),(.13,.108,.031,.038)],'jade',sides=20,squareness=.65)
    prism('marker_moulded_grip',[(.005,.074),(.073,.075),(.139,-.10),(.100,-.145),(.051,-.12),(.02,-.025)],.033,'rubber',.012)
    tube('marker_trigger_guard',[(0,-.067,.056),(0,-.081,-.025),(0,-.050,-.063),(0,.021,-.063),(0,.055,-.02)],.005,'metal')
    tube('marker_trigger',[(0,-.008,.04),(0,-.006,-.02),(0,-.027,-.03)],.004,'steel')
    tube('hopper_side_feed_neck',[(.037,-.047,.145),(.10,-.047,.19),(.16,-.047,.26)],.022,'jade')
    hopper=sphere('marker_paintball_hopper',(.16,-.047,.352),.111,'rubber');hopper.scale=(1.03,1.45,.82)
    lid=cylinder('hopper_lid',(.16,.039,.423),.047,.010,'jade',axis='Z',vertices=24);lid.rotation_euler.x=.30
    cylinder('hopper_seam',(.16,-.047,.351),.112,.008,'jade',axis='Z',vertices=28)
    cylinder('compressed_air_tank',(0,.252,-.115),.071,.285,'metal',vertices=28)
    end=sphere('air_tank_rounded_end',(0,.395,-.115),.071,'metal');end.scale=(1,.55,1)
    cylinder('tank_regulator',(0,.09,-.115),.033,.053,'steel',vertices=20)
    for y in [.18,.27,.34]:cylinder('tank_anti_slip_band',(0,y,-.115),.074,.020,'rubber',vertices=24)
    tube('marker_air_hose',[(.036,.10,-.109),(.061,.075,-.15),(.057,-.014,-.15),(.040,-.051,-.071)],.006,'rubber')
    box('marker_safety_button',(.046,.075,.105),(.007,.018,.012),'brass',.002)
    for side in [-1,1]:
        for y in [-.11,.03]:cylinder('marker_receiver_fastener',(side*.044,y,.106),.004,.003,'steel',axis='X',vertices=8)
    box('marker_scope_rail',(0,-.02,.16),(.052,.24,.013),'metal',.002)
    for i in range(10):box('marker_rail_tooth',(0,-.12+i*.022,.173),(.058,.008,.007),'metal',.001)
    cylinder('bolt',(.047,.06,.105),.008,.045,'steel',vertices=16)
    tube('bolt_handle',[(.048,.08,.105),(.068,.08,.10)],.004,'steel')
    sphere('bolt_knob',(.071,.08,.10),.008,'rubber')
    scope('paintball',False)
    root=bpy.data.objects.new('KS_WEAPON_ROOT',None);bpy.context.collection.objects.link(root)
    for obj in list(bpy.context.scene.objects):
        if obj!=root:obj.parent=root
    root['family']='paintball';root['barrel_direction']='glTF +Z';root['root']='grip area';root['prop']='original safe paintball marker'


def station():
    reset()
    for x in [-.21,.21]:
        box('upright', (x,0,.64), (.085,.11,1.28),'plank',.009)
        box('station_foot', (x,0,.055), (.15,.55,.11),'plank',.012)
    box('station_crossbar', (0,0,1.17), (.61,.14,.12),'plank_hi',.01)
    box('station_lower_brace', (0,.02,.3), (.57,.09,.08),'plank',.006)
    cylinder('hinge_axle', (0,-.18,1.4), .022,.78,'steel',axis='X')
    hinge=bpy.data.objects.new('platform_hinge',None)
    hinge.location=(0,-.18,1.4)
    bpy.context.collection.objects.link(hinge)
    platform=box('folding_platform', (0,0,1.425), (.78,.44,.065),'plank_hi',.013)
    platform.parent=hinge
    platform.matrix_parent_inverse=hinge.matrix_world.inverted()
    for x in [-.31,.31]:
        box('hinge_mount', (x,-.18,1.35), (.045,.09,.13),'metal',.005)
    box('latch', (0,-.11,1.27), (.052,.05,.14),'red',.006)
    for x in [-.24,.24]:
        cylinder('bolt_head', (x,-.077,1.17),.012,.009,'brass',vertices=12)
    # Target position is metadata, actual moving disk is controlled by game code.
    root=bpy.data.objects.new('KS_STATION_ROOT',None)
    bpy.context.collection.objects.link(root)
    for obj in list(bpy.context.scene.objects):
        if obj!=root and obj.parent is None:
            obj.parent=root
    root['target_center_blender']=[0,-.16,.88]
    root['perch_top_blender']=[0,0,1.458]


def export(name):
    # Mobile-friendly material batches. Keep optical surfaces and the bolt
    # separate so the runtime can hide glass or animate the bolt if desired.
    if name.startswith('ks-rifle-'):
        keep = {'bolt','bolt_handle','bolt_knob','scope_glass_front','scope_glass_rear'}
        groups = {}
        for obj in list(bpy.context.scene.objects):
            if obj.type == 'MESH' and obj.name not in keep:
                groups.setdefault(obj.data.materials[0].name, []).append(obj)
        for label, objects in groups.items():
            if len(objects) < 2:
                continue
            bpy.ops.object.select_all(action='DESELECT')
            for obj in objects:
                obj.select_set(True)
            bpy.context.view_layer.objects.active = objects[0]
            bpy.ops.object.join()
            bpy.context.object.name = 'static_batch_' + label.split(' | ')[0].replace(' ', '_')
        bpy.ops.object.select_all(action='DESELECT')
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH':obj.data.calc_loop_triangles()
    triangles=sum(len(o.data.loop_triangles) for o in bpy.context.scene.objects if o.type=='MESH')
    if name.startswith('ks-rifle-') and triangles>25000:
        movable={'bolt','bolt_handle','bolt_knob','scope_glass_front','scope_glass_rear'}
        ratio=min(1,23500/triangles)
        for obj in list(bpy.context.scene.objects):
            if obj.type=='MESH' and obj.name not in movable and len(obj.data.polygons)>16:
                bpy.context.view_layer.objects.active=obj
                mod=obj.modifiers.new('Near-view detail budget','DECIMATE');mod.ratio=ratio;mod.use_collapse_triangulate=True
                bpy.ops.object.modifier_apply(modifier=mod.name)
    file=OUT/f'{name}.glb'
    bpy.ops.export_scene.gltf(filepath=str(file),export_format='GLB',export_animations=False,export_extras=True,export_cameras=False,export_lights=False)
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH':obj.data.calc_loop_triangles()
    triangles=sum(len(o.data.loop_triangles) for o in bpy.context.scene.objects if o.type=='MESH')
    vertices=sum(len(o.data.vertices) for o in bpy.context.scene.objects if o.type=='MESH')
    bounds=[]
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH':
            bounds.extend(obj.matrix_world@Vector(c) for c in obj.bound_box)
    low=[min(v[i] for v in bounds) for i in range(3)]
    high=[max(v[i] for v in bounds) for i in range(3)]
    # Blender XYZ -> glTF X,Z,-Y.
    gltf_low=[low[0],low[2],-high[1]]
    gltf_high=[high[0],high[2],-low[1]]
    return {'file':file.name,'bytes':file.stat().st_size,'vertices':vertices,'triangles':triangles,'meshes':sum(o.type=='MESH' for o in bpy.context.scene.objects),'gltfBounds':{'min':gltf_low,'max':gltf_high}}


results=[]
for kind in ['airgun','sport','sniper','precision','final','paintball']:
    if args.only and kind!=args.only:continue
    if kind=='paintball':paintball_marker()
    else:gun(kind)
    results.append(export(f'ks-rifle-{kind}'))
if not args.only:
    station()
    results.append(export('ks-target-station'))
(OUT/'models-manifest.json').write_text(json.dumps({'schemaVersion':2,'revision':'v0.5-contoured-hero-props','units':'meters','axes':'glTF Y up, muzzle +Z','weaponsRoot':'grip area at origin','assets':results},indent=2))
print(json.dumps(results,indent=2))
