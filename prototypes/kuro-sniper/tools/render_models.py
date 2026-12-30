"""Render the actual original game meshes as product thumbnails, without proxy art."""
import argparse
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

p=argparse.ArgumentParser();p.add_argument('--models',required=True);p.add_argument('--textures',required=True);p.add_argument('--output',required=True);p.add_argument('--only',default='');a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);out=Path(a.output);out.mkdir(parents=True,exist_ok=True)
for family in ['airgun','sport','sniper','precision','final','paintball']:
    if a.only and family!=a.only:continue
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(Path(a.models)/('ks-rifle-'+family+'.glb')))
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];coords=[o.matrix_world@Vector(v) for o in meshes for v in o.bound_box]
    low=Vector([min(v[i] for v in coords) for i in range(3)]);high=Vector([max(v[i] for v in coords) for i in range(3)]);center=(low+high)*.5
    wood=Path(a.textures)/'rifle-walnut-v1.png'
    for m in bpy.data.materials:
        if not m.use_nodes:continue
        principled=m.node_tree.nodes.get('Principled BSDF')
        if not principled:continue
        if 'walnut' in m.name.lower() and wood.exists():
            tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(wood),check_existing=True);m.node_tree.links.new(tex.outputs['Color'],principled.inputs['Base Color'])
        if principled.inputs['Metallic'].default_value>.4:
            noise=m.node_tree.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=180;noise.inputs['Detail'].default_value=2
            bump=m.node_tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.12;bump.inputs['Distance'].default_value=.001;m.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height']);m.node_tree.links.new(bump.outputs['Normal'],principled.inputs['Normal'])
    floor_mat=bpy.data.materials.new('Studio warm ivory');floor_mat.use_nodes=True;bs=floor_mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.73,.69,.60,1);bs.inputs['Roughness'].default_value=.84
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,low.z-.025));bpy.context.object.data.materials.append(floor_mat)
    scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=16;scene.cycles.use_denoising=True;scene.cycles.max_bounces=4;scene.cycles.diffuse_bounces=2;scene.cycles.glossy_bounces=2;scene.render.threads_mode='FIXED';scene.render.threads=2
    scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.65,.69,.71,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.55
    for name,pos,power,size,color in [('key',(1.2,-1.0,2.1),260,2.4,(1,.91,.77)),('softbox',(-1,.3,1.3),150,2.0,(.72,.84,1)),('rim',(.4,2,1.8),210,1.4,(1,.95,.83))]:
        light=bpy.data.lights.new(name,'AREA');light.energy=power;light.shape='DISK';light.size=size;light.color=color;obj=bpy.data.objects.new(name,light);scene.collection.objects.link(obj);obj.location=Vector(pos)+center;obj.rotation_euler=(center-obj.location).to_track_quat('-Z','Y').to_euler()
    camera=bpy.data.cameras.new('Actual-model product view');obj=bpy.data.objects.new('Actual-model product view',camera);scene.collection.objects.link(obj);obj.location=center+Vector((2.5,.42,.90));obj.rotation_euler=(center-obj.location).to_track_quat('-Z','Y').to_euler();camera.type='ORTHO';camera.ortho_scale=max(1.65,(high.y-low.y)*1.20);scene.camera=obj
    scene.render.resolution_x=1024;scene.render.resolution_y=512;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False;scene.render.filepath=str(out/(family+'.png'));scene.view_settings.view_transform='AgX';bpy.ops.render.render(write_still=True)
    print('MODEL_THUMBNAIL',family,scene.render.filepath,flush=True)
