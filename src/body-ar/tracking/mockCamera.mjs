// Browser checks only. Pass to Playwright's page.addInitScript(mockCamera, 2).
// This supplies live canvas frames, leaving the real detector and masks in place.
export function mockCamera(players = 1) {
  window.bodyStreams = []
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    window.bodyCameraFacing = constraints.video.facingMode
    const camera = document.createElement('canvas')
    camera.width = Math.max(640, 260 * players)
    camera.height = 480
    const ctx = camera.getContext('2d')
    const stream = camera.captureStream(25)
    window.bodyStreams.push(stream)

    function stroke(color, width, ...coords) {
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.moveTo(coords[0], coords[1])
      for (let i = 2; i < coords.length; i += 2) ctx.lineTo(coords[i], coords[i + 1])
      ctx.stroke()
    }

    function draw() {
      ctx.fillStyle = '#ece6de'
      ctx.fillRect(0, 0, camera.width, camera.height)
      ctx.lineCap = ctx.lineJoin = 'round'
      for (let i = 0; i < players; i++) {
        ctx.save()
        ctx.translate(camera.width * (i + .5) / players + (window.bodyOffset || 0), 17)
        ctx.scale(.9, .9)
        const skin = '#c48666', tee = i % 2 ? '#9f5130' : '#173f64', trousers = '#363a4d'
        for (const s of [-1, 1]) {
          stroke('#261817', 22, s * 54, 462, s * 23, 462)
          stroke(trousers, 38, s * 25, 245, s * 30, 330, s * 28, 443)
          stroke(trousers, 44, s * 22, 220, s * 30, 302)
          if (window.bodyMove === 'lowOval') {
            stroke(skin, 19, s * 46, 120, s * 77, 197, s * 29, 272)
            stroke(tee, 35, s * 41, 113, s * 60, 147)
          } else if (window.bodyMove === 'up' || (window.bodyMove === 'wave' && s < 0)) {
            stroke(skin, 20, s * 46, 120, s * 92, 70, s * 110, 5)
            stroke(tee, 35, s * 41, 113, s * 67, 86)
          } else if (window.bodyMove === 'wide') {
            stroke(skin, 20, s * 46, 120, s * 185, 115)
            stroke(tee, 35, s * 41, 113, s * 78, 115)
          } else {
            stroke(skin, 20, s * 46, 120, s * 76, 190, s * 86, 270)
            stroke(tee, 35, s * 41, 113, s * 62, 145)
          }
        }
        stroke(skin, 26, 0, 73, 0, 110)
        stroke(tee, 93, 0, 139, 0, 200)
        stroke(tee, 88, 0, 135, 0, 173)
        stroke(skin, 61, 0, 42, 0, 60)
        stroke('#382015', 29, -18, 29, -10, 19, 12, 18, 20, 28)
        for (const s of [-1, 1]) stroke('#1c1e23', 5, s * 12, 49, s * 13, 49)
        stroke('#602e1c', 3, -8, 66, 0, 70, 8, 66)
        ctx.restore()
      }
    }
    const timer = setInterval(() => stream.active ? draw() : clearInterval(timer), 40)
    return stream
  }
}
