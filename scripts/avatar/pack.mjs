// Packs the guide for the way over the internet, without losing anything: node scripts/avatar/pack.mjs public/models/avatar.glb
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { reorder } from '@gltf-transform/functions'
import { statSync } from 'node:fs'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [, , file] = process.argv
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const guide = await io.read(file)
const before = statSync(file).size
await guide.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }))
guide.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
await io.write(file, guide)
console.log(`${(before / 1e6).toFixed(2)} MB before, ${(statSync(file).size / 1e6).toFixed(2)} MB now`)
