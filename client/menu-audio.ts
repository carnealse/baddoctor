type Playlist = { songs: string[]; announcements: string[] }
const musicLevel = 0.5
const underSpeech = 0.1

// Draw without replacement. Don't repeat the last clip across a reshuffle.
function rotation(files: string[]) {
  let bag: string[] = []
  let last = ''
  return () => {
    if (!bag.length) bag = files.slice()
    let i = Math.floor(Math.random() * bag.length)
    if (bag.length > 1 && bag[i] === last) i = (i + 1) % bag.length
    last = bag.splice(i, 1)[0]
    return last
  }
}

// Bring quiet recordings forward without clipping or changing the files.
function speechLevel(buffer: AudioBuffer) {
  let peak = 0
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const samples = buffer.getChannelData(c)
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]))
  }
  return Math.min(3, 0.75 / peak)
}

export function createMenuAudio(ctx: AudioContext) {
  const music = ctx.createGain()
  music.gain.value = musicLevel
  music.connect(ctx.destination)
  const voice = ctx.createGain()
  voice.connect(ctx.destination)
  let playlist: Promise<Playlist> | undefined

  function channel(name: keyof Playlist, output: GainNode) {
    const speaking = name === 'announcements'
    let controller: AbortController | undefined
    let source: AudioBufferSourceNode | undefined

    async function run(signal: AbortSignal) {
      let due = ctx.currentTime
      playlist ??= fetch('/api/menu-audio').then(res => {
        if (!res.ok) throw new Error('Cannot load menu playlist')
        return res.json()
      })
      const files = (await playlist)[name]
      const draw = rotation(files)

      async function next() {
        // Preload one clip during the gap. Only the previous clip's end starts a new gap.
        if (speaking) due += 10 + Math.random() * 20
        for (let attempt = 0; attempt < files.length && !signal.aborted; attempt++) {
          const url = draw()
          let buffer: AudioBuffer
          try {
            const res = await fetch(url, { signal })
            if (!res.ok) throw new Error(res.statusText)
            buffer = await ctx.decodeAudioData(await res.arrayBuffer())
          } catch (error) {
            if (!signal.aborted) console.warn('Skipping audio', url, error)
            continue
          }
          if (signal.aborted) return
          const clip = ctx.createBufferSource()
          clip.buffer = buffer
          clip.connect(output)
          clip.loop = !speaking && files.length === 1
          let start = ctx.currentTime
          if (speaking) {
            voice.gain.value = speechLevel(buffer)
            start = Math.max(due, ctx.currentTime + 0.25)
            const end = start + buffer.duration
            music.gain.setValueAtTime(musicLevel, start - 0.25)
            music.gain.linearRampToValueAtTime(underSpeech, start)
            music.gain.setValueAtTime(underSpeech, end)
            music.gain.linearRampToValueAtTime(musicLevel, end + 0.65)
          }
          source = clip
          clip.onended = () => {
            clip.disconnect()
            if (signal.aborted) return
            source = undefined
            due = start + buffer.duration
            void next()
          }
          clip.start(start)
          return
        }
      }
      await next()
    }

    return (enabled: boolean) => {
      if (enabled === !!controller) return
      if (enabled) {
        controller = new AbortController()
        void run(controller.signal).catch(error => {
          playlist = undefined
          console.warn('Menu audio unavailable', error)
        })
        return
      }
      controller?.abort()
      controller = undefined
      if (source) {
        source.onended = null
        source.stop()
        source.disconnect()
        source = undefined
      }
      if (speaking) {
        music.gain.cancelScheduledValues(0)
        music.gain.setTargetAtTime(musicLevel, ctx.currentTime, 0.08)
      }
    }
  }

  const songs = channel('songs', music)
  const announcements = channel('announcements', voice)
  return (playMusic: boolean, playAnnouncements: boolean) => {
    songs(playMusic)
    announcements(playAnnouncements)
  }
}
