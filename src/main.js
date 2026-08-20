import './style.css'
import { CONFIG } from './config.js'
import { supabase, supabaseConfigured } from './supabase.js'

function isDesktopGuest() {
  const host = location.hostname
  if (host === 'localhost' || host === '127.0.0.1') return false
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const wide = window.matchMedia('(min-width: 768px)').matches
  return finePointer && wide
}

const app = document.querySelector('#app')
const desktopBlocked = isDesktopGuest()

if (desktopBlocked) {
  app.innerHTML = `
  <div class="desktop-gate" role="status">
    <p class="desktop-gate__eyebrow">Party Invitation</p>
    <h1 class="desktop-gate__names">${CONFIG.groom} &amp; ${CONFIG.bride}</h1>
    <p class="desktop-gate__message">Please open this link on your phone</p>
  </div>
`
} else {
  app.innerHTML = `
  <div class="gate" id="gate">
    <p class="gate__eyebrow">Party Invitation</p>
    <button type="button" class="letter" id="open-invite" aria-label="Open invitation">
      <span class="letter__stage">
        <img
          class="letter__poster"
          id="letter-poster"
          src="/letter-poster.png?v=ccd5ae-yellow"
          alt=""
          width="720"
          height="1280"
          decoding="async"
          fetchpriority="high"
        />
        <video
          class="letter__video"
          id="letter-video"
          src="/letter.mp4?v=ccd5ae-yellow"
          playsinline
          webkit-playsinline
          muted
          preload="auto"
          aria-hidden="true"
        ></video>
      </span>
    </button>
    <p class="gate__hint">Tap the envelope to open</p>
  </div>

  <main class="page" id="page" hidden>
    <section class="section childhood" id="childhood">
      <div class="section__inner reveal">
        <h2 class="childhood__subtitle">Welcome to Our Party</h2>
        <figure class="childhood__frame">
          <img
            src="/images/childhood-together.png"
            alt="David and Mariga childhood photos"
          />
        </figure>
      </div>
    </section>

    <section class="section expect" id="expect">
      <div class="section__inner">
        <div class="expect__block">
          <h2 class="expect__title">What to expect?</h2>
          <ul class="expect__list">
            <li>Swedish buffet &amp; drinks</li>
            <li>Music, dancing and good vibes</li>
            <li>and most importantly: Love, Laughter &amp; Unforgettable Memories</li>
          </ul>
        </div>
        <div class="expect__divider" aria-hidden="true"></div>
        <div class="expect__block">
          <h2 class="expect__title">What to bring</h2>
          <ul class="expect__list">
            <li>Your best dance moves</li>
            <li>Swimsuit (optional)</li>
            <li>Good Vibes</li>
          </ul>
        </div>
      </div>
    </section>

    <section class="section details" id="details">
      <div class="details-collage">
        <img
          class="details-collage__photo"
          src="/images/childhood-lineart-collage.png"
          alt=""
          width="737"
          height="1137"
        />
        <div class="details-collage__panel reveal">
          <h2 class="section__title">Details</h2>
          <div class="details__ornament" aria-hidden="true"></div>
          <ul class="details__list">
            <li class="details__item">
              <h3>Date</h3>
              <p>August 29, ${CONFIG.year}</p>
            </li>
            <li class="details__item">
              <h3>Time</h3>
              <p>${CONFIG.time}</p>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="section location" id="location">
      <div class="section__inner">
        <h2 class="section__title">Location</h2>
        <p class="section__lead">
          You'll find the exact spot on the map. We'll be waiting for you there.
        </p>
        <div class="map-wrap">
          <a
            class="map-btn"
            href="${CONFIG.mapsUrl}"
            rel="noopener noreferrer"
          >
            Open Google Maps
          </a>
        </div>
      </div>
    </section>

    <section class="section rsvp" id="rsvp">
      <div class="section__inner reveal">
        <h2 class="section__title">Confirm your attendance</h2>
        <form class="rsvp-form" id="rsvp-form" novalidate>
          <label>
            Full name
            <input
              name="name"
              type="text"
              autocomplete="name"
              required
              placeholder="Name Surname"
            />
          </label>
          <label>
            Attendance
            <select name="attendance" required>
              <option value="" disabled selected>Select</option>
              <option value="ვიქნები">ვიქნები</option>
              <option value="სამწუხაროდ ვერ მოვალ">სამწუხაროდ ვერ მოვალ</option>
            </select>
          </label>
          <label>
            Which song would you like at the party (optional)
            <input
              name="song"
              type="text"
              inputmode="url"
              autocomplete="off"
              placeholder="სასურველია გაგვიზიაროთ youtube ლინკი"
            />
          </label>
          <button type="submit" id="rsvp-submit">Send</button>
          <p class="form-status" id="form-status" role="status" aria-live="polite"></p>
        </form>
        <figure class="rsvp__owls" aria-hidden="true">
          <img src="/images/owls.png" alt="" width="412" height="356" />
        </figure>
      </div>
    </section>

  </main>

`
}

if (!desktopBlocked) {
const gate = document.getElementById('gate')
const page = document.getElementById('page')
const openBtn = document.getElementById('open-invite')
const letterVideo = document.getElementById('letter-video')
const form = document.getElementById('rsvp-form')
const formStatus = document.getElementById('form-status')
const submitBtn = document.getElementById('rsvp-submit')

let isOpening = false

// Keep envelope closed until the guest taps — never autoplay the letter video
if (letterVideo) {
  letterVideo.pause()
  letterVideo.muted = true
  letterVideo.setAttribute('playsinline', '')
  letterVideo.removeAttribute('autoplay')
  const freezeClosed = () => {
    try {
      if (!isOpening) {
        letterVideo.pause()
        letterVideo.currentTime = 0
      }
    } catch {
      /* ignore seek errors before ready */
    }
  }
  letterVideo.addEventListener('loadedmetadata', freezeClosed, { once: true })
  letterVideo.addEventListener('loadeddata', freezeClosed, { once: true })
}

let ytPlayer = null

function loadYouTubeAPI() {
  return new Promise((resolve) => {
    if (window.YT?.Player) {
      resolve()
      return
    }
    const tag = document.createElement('script')
    tag.src = 'https://www.youtube.com/iframe_api'
    document.head.appendChild(tag)
    window.onYouTubeIframeAPIReady = () => resolve()
  })
}

async function startMusic() {
  await loadYouTubeAPI()
  if (ytPlayer) {
    ytPlayer.unMute()
    ytPlayer.setVolume(CONFIG.musicVolume)
    ytPlayer.playVideo()
    return
  }

  ytPlayer = new window.YT.Player('yt-player', {
    height: '1',
    width: '1',
    videoId: CONFIG.youtubeId,
    playerVars: {
      autoplay: 1,
      controls: 0,
      disablekb: 1,
      fs: 0,
      modestbranding: 1,
      playsinline: 1,
      rel: 0,
      loop: 1,
      playlist: CONFIG.youtubeId,
    },
    events: {
      onReady(event) {
        event.target.unMute()
        event.target.setVolume(CONFIG.musicVolume)
        event.target.playVideo()
      },
      onStateChange(event) {
        if (event.data === window.YT.PlayerState.ENDED) {
          event.target.playVideo()
        }
      },
    },
  })
}

function revealInvitation() {
  gate.classList.add('is-hidden')
  page.hidden = false
  requestAnimationFrame(() => {
    page.classList.add('is-visible')
  })
  observeReveals()
}

function openInvitation() {
  if (isOpening) return
  isOpening = true
  startMusic().catch(() => {})
  openBtn.classList.add('is-opening')
  gate.classList.add('is-opening')

  let finished = false
  const finish = () => {
    if (finished) return
    finished = true
    letterVideo?.removeEventListener('ended', finish)
    letterVideo?.removeEventListener('timeupdate', onProgress)
    window.clearTimeout(fallbackTimer)
    revealInvitation()
  }

  const duration = Number.isFinite(letterVideo?.duration) && letterVideo.duration > 0
    ? letterVideo.duration
    : 4.5
  const fallbackMs = Math.max(3200, (duration + 0.5) * 1000)
  const fallbackTimer = window.setTimeout(finish, fallbackMs)

  const onProgress = () => {
    // Ensure we don't freeze at frame 0 if a late loadeddata fires
    if (letterVideo && letterVideo.currentTime > 0.05) {
      letterVideo.removeEventListener('timeupdate', onProgress)
    }
  }

  letterVideo?.addEventListener('ended', finish, { once: true })
  letterVideo?.addEventListener('timeupdate', onProgress)

  const tryPlay = () => {
    if (!letterVideo) {
      finish()
      return
    }
    try {
      letterVideo.muted = true
      letterVideo.currentTime = 0
    } catch {
      /* ignore */
    }
    const playPromise = letterVideo.play()
    if (playPromise?.catch) {
      playPromise.catch(() => {
        // Retry once; if still blocked, wait for fallback timer (do not skip animation instantly)
        letterVideo.play().catch(() => {})
      })
    }
  }

  tryPlay()
}

openBtn.addEventListener('click', openInvitation)

// Try as soon as the page loads; many browsers only allow sound after a tap.
startMusic().catch(() => {})

function observeReveals() {
  const nodes = document.querySelectorAll('.reveal')
  if (!('IntersectionObserver' in window)) {
    nodes.forEach((n) => n.classList.add('is-in'))
    return
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in')
          io.unobserve(entry.target)
        }
      })
    },
    { threshold: 0.18 },
  )
  nodes.forEach((n) => io.observe(n))
}

async function saveRsvpToDatabase(data) {
  if (!supabaseConfigured || !supabase) {
    throw new Error('database not configured')
  }

  const { error } = await supabase.from('rsvps').insert({
    name: data.name,
    attendance: data.attendance,
    guest_count: data.guestCount,
    song: data.song || null,
  })

  if (error) throw error
}

async function notifyRsvpByEmail(data) {
  const email = CONFIG.rsvpEmail.trim()
  if (!email) return

  const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(email)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      _subject: `წვეულების RSVP — ${data.name}`,
      _template: 'table',
      _captcha: 'false',
      სახელები: data.name,
      პერსონები: data.guestCount,
      დასწრება: data.attendance,
      სიმღერა: data.song || '—',
    }),
  })

  if (!res.ok) throw new Error('email notify failed')
}

async function submitRsvp(data) {
  if (supabaseConfigured) {
    await saveRsvpToDatabase(data)
    try {
      await notifyRsvpByEmail(data)
    } catch {
      // List was saved; email failure should not block the guest.
    }
    return { ok: true }
  }

  // Fallback until Supabase is connected: email only
  await notifyRsvpByEmail(data)
  return { ok: true }
}

const nameField = form.elements.namedItem('name')
const attendanceField = form.elements.namedItem('attendance')

function clearFieldErrors() {
  form.querySelectorAll('.is-invalid').forEach((field) => {
    field.classList.remove('is-invalid')
  })
}

function markInvalid(field) {
  field?.classList.add('is-invalid')
}

function bindClearOnEdit(field) {
  field?.addEventListener('input', () => field.classList.remove('is-invalid'))
  field?.addEventListener('change', () => field.classList.remove('is-invalid'))
}

bindClearOnEdit(nameField)
bindClearOnEdit(attendanceField)

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  formStatus.classList.remove('is-error')
  formStatus.textContent = ''
  clearFieldErrors()

  const fd = new FormData(form)
  const data = {
    name: String(fd.get('name') || '').trim(),
    guestCount: 1,
    attendance: String(fd.get('attendance') || ''),
    song: String(fd.get('song') || '').trim(),
  }

  let hasError = false
  if (!data.name) {
    markInvalid(nameField)
    hasError = true
  }
  if (!data.attendance) {
    markInvalid(attendanceField)
    hasError = true
  }

  if (hasError) {
    formStatus.classList.add('is-error')
    formStatus.textContent = 'Please fill in the required fields.'
    form.querySelector('.is-invalid')?.focus()
    return
  }

  submitBtn.disabled = true
  formStatus.textContent = 'Sending...'

  try {
    await submitRsvp(data)
    form.reset()
    clearFieldErrors()
    formStatus.textContent = ''
    showRsvpFeedback(data.attendance)
  } catch {
    formStatus.classList.add('is-error')
    formStatus.textContent = 'Could not send. Please try again.'
  } finally {
    submitBtn.disabled = false
  }
})

function isAttending(attendance) {
  const value = String(attendance)
  if (value.includes("I'll be there")) return true
  return value.includes('ვიქნები') && !value.includes('ვერ')
}

function showRsvpFeedback(attendance) {
  document.getElementById('rsvp-feedback')?.remove()

  const attending = isAttending(attendance)
  const overlay = document.createElement('div')
  overlay.id = 'rsvp-feedback'
  overlay.className = `rsvp-feedback ${attending ? 'rsvp-feedback--yes' : 'rsvp-feedback--no'}`
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')

  overlay.innerHTML = attending
    ? `
      <div class="rsvp-feedback__card">
        <div class="rsvp-feedback__glow" aria-hidden="true"></div>
        <p class="rsvp-feedback__hearts" aria-hidden="true">♡</p>
        <h3 class="rsvp-feedback__title">Thank you for your reply</h3>
        <p class="rsvp-feedback__text">
          See you on ${CONFIG.dateLabel} at ${CONFIG.time}
        </p>
        <button type="button" class="rsvp-feedback__btn" id="rsvp-feedback-close">OK</button>
      </div>
    `
    : `
      <div class="rsvp-feedback__card">
        <img
          class="rsvp-feedback__gif"
          src="https://media.giphy.com/media/OPU6wzx8JrHna/giphy.gif"
          alt="Sad reaction"
        />
        <h3 class="rsvp-feedback__title">Sorry to hear that...</h3>
        <p class="rsvp-feedback__text">Thank you for letting us know</p>
        <button type="button" class="rsvp-feedback__btn" id="rsvp-feedback-close">Close</button>
      </div>
    `

  document.body.appendChild(overlay)
  requestAnimationFrame(() => overlay.classList.add('is-visible'))

  const close = () => {
    overlay.classList.remove('is-visible')
    window.setTimeout(() => overlay.remove(), 280)
  }

  overlay.querySelector('#rsvp-feedback-close')?.addEventListener('click', close)
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close()
  })
}
}
