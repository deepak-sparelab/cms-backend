const { open } = require('node:fs/promises');
const { join } = require('node:path');
const express = require('express');
const { send } = require('./http');

const presets = ['audi', 'mercedes-benz', 'mg'];

async function installed(path) {
  let file;
  try {
    file = await open(path, 'r');
    const header = Buffer.alloc(12);
    await file.read(header, 0, header.length, 0);
    return header.toString('ascii', 0, 4) === 'glTF' &&
      header.readUInt32LE(4) === 2 &&
      header.readUInt32LE(8) === (await file.stat()).size;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  } finally {
    await file?.close();
  }
}

function vehicleRoutes(root = join(__dirname, '..', 'vehicles')) {
  const router = express.Router();
  const path = id => join(root, id + '.glb');
  router.get('/', async (req, res) => {
    const found = await Promise.all(presets.map(id => installed(path(id))));
    res.set('Cache-Control', 'no-store');
    send(res, presets.filter((id, index) => found[index]));
  });
  for (const id of presets) {
    router.get('/' + id + '.glb', async (req, res, next) => {
      if (!await installed(path(id))) return next();
      res.type('model/gltf-binary').sendFile(path(id));
    });
  }
  return router;
}

module.exports = { presets, vehicleRoutes };
