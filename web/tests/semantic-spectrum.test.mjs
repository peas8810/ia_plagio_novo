import {test} from 'node:test';import assert from 'node:assert/strict';
import {project,unproject,spectrumHeight,nearestSample} from '../lib/semantic-spectrum.mjs';
test('flat surface when pointer is absent regardless of animation time',()=>{for(const u of [0,.5,1])for(const v of [0,.5,1])assert.equal(spectrumHeight(u,v,null,1000),2)});
test('isometric inverse maps a pointer back to the surface',()=>{for(const [u,v] of [[0,0],[1,1],[.23,.7],[.58,.43]]){const p=project(u,v),q=unproject(p.x,p.y);assert.ok(Math.abs(q.u-u)<1e-9);assert.ok(Math.abs(q.v-v)<1e-9)}});
test('hover raises both the floor and a stronger local peak without exceeding bounds',()=>{const point={u:.5,v:.5};const near=spectrumHeight(.5,.5,point,1000),far=spectrumHeight(0,0,point,1000);assert.ok(near>far);assert.ok(far>2);assert.ok(near<=110);assert.notEqual(spectrumHeight(.5,.5,point,1000),spectrumHeight(.5,.5,point,1200))});
test('cursor selects the closest illustrative text sample',()=>{assert.equal(nearestSample({u:.52,v:.4},[{u:.2,v:.7},{u:.58,v:.43},{u:.8,v:.7}]),1)});
