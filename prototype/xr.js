// A world-locked navigation panel, shared by passthrough AR and stereo VR.
export async function startHoneycombXR(mode, engine, ended) {
  const session = await navigator.xr.requestSession(mode)
  let gl
  let unsubscribe
  session.addEventListener('end', () => {
    unsubscribe?.()
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    ended()
  }, { once: true })
  try {
    gl = document.createElement('canvas').getContext('webgl', { xrCompatible: true, alpha: true })
    if (!gl) throw new Error('WebGL unavailable')
    const layer = new XRWebGLLayer(session, gl)
    session.updateRenderState({ baseLayer: layer })
    const space = await session.requestReferenceSpace('local')
    const program = gl.createProgram()
    function shader(type, source) {
      const s = gl.createShader(type)
      gl.shaderSource(s, source)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
      gl.attachShader(program, s)
    }
    shader(gl.VERTEX_SHADER, 'attribute vec2 p; uniform mat4 eye,projection; varying vec2 uv; void main(){uv=vec2(p.x,-p.y)*0.5+0.5; gl_Position=projection*eye*vec4(p.x*0.8,p.y*0.5,-1.6,1.0);}')
    shader(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec2 uv; uniform sampler2D panel; void main(){gl_FragColor=texture2D(panel,uv);}')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const p = gl.getAttribLocation(program, 'p')
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    const eye = gl.getUniformLocation(program, 'eye')
    const projection = gl.getUniformLocation(program, 'projection')
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 600
    const ctx = canvas.getContext('2d')
    let buttons = [], hovered = new Set(), dirty = true
    unsubscribe = engine.subscribe(() => { dirty = true })
    function paint() {
      const f = engine.frame()
      buttons = []
      ctx.fillStyle = '#10232c'
      ctx.fillRect(0, 0, 960, 600)
      ctx.textAlign = 'center'
      function label(x, y, value, width) {
        ctx.fillStyle = '#fff'
        ctx.font = '24px sans-serif'
        ctx.fillText(value, x, y, width)
      }
      function button(x, y, w, title, run, active = false) {
        ctx.fillStyle = hovered.has(buttons.length) ? '#92652e' : active ? '#237d77' : '#304e5d'
        ctx.fillRect(x-w/2, y-25, w, 50)
        label(x, y+8, title, w-12)
        buttons.push({x,y,w,run})
      }
      label(480, 38, f.plugin.title+' · '+f.topology.toUpperCase()+' · '+f.mode, 900)
      label(480, 76, 'Aim and trigger or pinch to choose', 900)
      const coords = {nw:[355,153],ne:[605,153],w:[220,245],e:[740,245],sw:[355,337],se:[605,337]}
      for (const [dir,[x,y]] of Object.entries(coords)) {
        const cube = f.topology === 'cube' && f.mode !== 'ACT'
        const n = cube ? f.cubeDirMap[dir] : f.flowerRing[dir]
        button(x,y,234,(cube && n ? n.roleShort+' ' : '')+(n?.label || '—'), () => engine.dir(dir), f.focusDir === dir || f.selectedDirs.includes(dir))
      }
      button(480,245,240,f.flowerCentre?.label || 'Enter', () => engine.inward())
      const controls = [['Back',()=>engine.outward(false)],['Hex / Cube',()=>engine.setTopology()],['Verbs',()=>engine.toggleAct()],['Exit XR',()=>session.end()]]
      if (f.topology === 'hex') controls.push(['Select',()=>engine.toggleSelect()])
      controls.forEach(([s,run],i)=>button(105+i*185,428,174,s,run))
      if (f.canPage) {
        button(350,510,210,'Previous page',()=>engine.stack(-1))
        button(610,510,210,'Next page',()=>engine.stack(1))
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas)
      dirty = false
    }
    function hit(frame, source) {
      const m = frame.getPose(source.targetRaySpace,space)?.transform.matrix
      if (!m || m[10] <= 0.0001) return -1
      const t = (m[14]+1.6)/m[10]
      if (t < 0) return -1
      const x = ((m[12]-t*m[8])/1.6+0.5)*960
      const y = (0.5-(m[13]-t*m[9]))*600
      return buttons.findIndex(b=>Math.abs(x-b.x)<=b.w/2 && Math.abs(y-b.y)<=25)
    }
    session.addEventListener('select', e => buttons[hit(e.frame,e.inputSource)]?.run())
    function draw(_,frame) {
      session.requestAnimationFrame(draw)
      const pose = frame.getViewerPose(space)
      if (!pose) return
      const next = new Set(Array.from(session.inputSources,s=>hit(frame,s)))
      if (next.size !== hovered.size || [...next].some(i=>!hovered.has(i))) dirty = true
      hovered = next
      if (dirty) paint()
      gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer)
      gl.clearColor(0,0,0,mode === 'immersive-ar' ? 0 : 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
      for (const view of pose.views) {
        const v = layer.getViewport(view)
        gl.viewport(v.x,v.y,v.width,v.height)
        gl.uniformMatrix4fv(eye,false,view.transform.inverse.matrix)
        gl.uniformMatrix4fv(projection,false,view.projectionMatrix)
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      }
    }
    session.requestAnimationFrame(draw)
    return session
  } catch (e) {
    await session.end()
    throw e
  }
}
