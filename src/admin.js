import './admin.css'
import { CONFIG } from './config.js'
import { supabase, supabaseConfigured } from './supabase.js'

const app = document.querySelector('#admin-app')
const SESSION_KEY = 'party-admin-ok'
const CONFIRM_ONE = 'წაშლა'
const CONFIRM_ALL = 'ყველას წაშლა'

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function formatDate(iso) {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('ka-GE', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function isYes(attendance) {
  const value = String(attendance)
  if (value.includes("I'll be there")) return true
  return value.includes('ვიქნები') && !value.includes('ვერ')
}

function parseGuestNames(name) {
  return String(name || '')
    .split(/[\n,;]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function guestCountOf(row) {
  const fromNames = parseGuestNames(row.name).length
  if (fromNames > 0) return fromNames
  const n = Number(row.guest_count)
  return Number.isFinite(n) && n > 0 ? n : 1
}

function namesListHtml(name) {
  const names = parseGuestNames(name)
  if (names.length === 0) return '—'
  if (names.length === 1) return escapeHtml(names[0])
  return `<ol class="name-list">${names.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ol>`
}

function renderSetup() {
  app.innerHTML = `
    <main class="admin">
      <section class="panel setup">
        <h1 class="admin__title">ბაზა ჯერ არ არის მიერთებული</h1>
        <p class="admin__lead">უფასო Supabase პროექტი სჭირდება RSVP სიისთვის. ერთხელ გავაკეთებთ:</p>
        <ol>
          <li>გახსენი <a href="https://supabase.com" target="_blank" rel="noopener">supabase.com</a> და შექმენი უფასო project</li>
          <li>SQL Editor-ში ჩასვი ფაილი <code>supabase/schema.sql</code> და Run</li>
          <li>Settings → API-დან დააკოპირე Project URL და anon public key</li>
          <li>პროექტის ფოლდერში შექმენი <code>.env</code> (იხ. <code>.env.example</code>)</li>
          <li>Vercel-ზე იგივე ცვლადები დაამატე Environment Variables-ში, შემდეგ თავიდან დააპაბლიშე</li>
        </ol>
      </section>
    </main>
  `
}

function renderLogin(error = '') {
  app.innerHTML = `
    <main class="admin">
      <section class="gate-card">
        <h1 class="admin__title">RSVP ადმინი</h1>
        <p class="admin__lead">შეიყვანე პაროლი სტუმრების პასუხების სანახავად</p>
        <form id="login-form">
          <label>
            პაროლი
            <input type="password" name="password" autocomplete="current-password" required />
          </label>
          <button type="submit">შესვლა</button>
        </form>
        ${error ? `<p class="error">${error}</p>` : ''}
      </section>
    </main>
  `

  document.getElementById('login-form').addEventListener('submit', (event) => {
    event.preventDefault()
    const password = new FormData(event.currentTarget).get('password')
    if (!CONFIG.adminPassword) {
      renderLogin('პაროლი .env-ში არ არის მითითებული (VITE_ADMIN_PASSWORD).')
      return
    }
    if (String(password) !== CONFIG.adminPassword) {
      renderLogin('პაროლი არასწორია.')
      return
    }
    sessionStorage.setItem(SESSION_KEY, '1')
    void renderDashboard()
  })
}

function attendanceBadge(attendance) {
  const yes = isYes(attendance)
  return `<span class="badge ${yes ? 'badge--yes' : 'badge--no'}">${escapeHtml(attendance)}</span>`
}

function songCell(song) {
  if (!song) return '—'
  const safe = String(song)
  const isLink = /^https?:\/\//i.test(safe)
  if (isLink) {
    return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${escapeHtml(safe)}</a>`
  }
  return escapeHtml(safe)
}

async function loadRsvps() {
  const { data, error } = await supabase
    .from('rsvps')
    .select('id, name, attendance, guest_count, song, created_at')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

async function deleteRsvpById(id) {
  const { error } = await supabase.from('rsvps').delete().eq('id', id)
  if (error) throw error
}

async function deleteAllRsvps() {
  const { error } = await supabase.from('rsvps').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  if (error) throw error
}

async function createRsvp({ name, guestCount, attendance, song }) {
  const { error } = await supabase.from('rsvps').insert({
    name,
    guest_count: guestCount,
    attendance,
    song: song || null,
  })
  if (error) throw error
}

function exportCsv(rows) {
  const header = ['name', 'guest_count', 'attendance', 'song', 'created_at']
  const lines = [header.join(',')]
  rows.forEach((row) => {
    const values = [
      row.name,
      guestCountOf(row),
      row.attendance,
      row.song || '',
      row.created_at || '',
    ].map((value) => {
      const text = String(value).replaceAll('"', '""')
      return `"${text}"`
    })
    lines.push(values.join(','))
  })
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `rsvp-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function openAddModal({ onSaved }) {
  const placeholders = ['დავით ვარდანიძე', 'მარიამ ნებიერიძე']
  const overlay = document.createElement('div')
  overlay.className = 'modal-overlay'
  overlay.innerHTML = `
    <div class="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="add-modal-title">
      <h2 id="add-modal-title" class="modal__title">ჩანაწერის დამატება</h2>
      <p class="modal__body">ხელით დაამატე სტუმრის პასუხი</p>
      <form id="add-rsvp-form" class="add-form">
        <label>
          პერსონების რაოდენობა
          <select name="guestCount" id="add-guest-count" required>
            <option value="1" selected>1</option>
            <option value="2">2</option>
            <option value="3">3</option>
            <option value="4">4</option>
          </select>
        </label>
        <div id="add-name-fields" class="add-form__names"></div>
        <label>
          დასწრება
          <select name="attendance" required>
            <option value="ვიქნები" selected>ვიქნები</option>
            <option value="სამწუხაროდ ვერ მოვალ">სამწუხაროდ ვერ მოვალ</option>
          </select>
        </label>
        <label>
          სიმღერა (არასავალდებულო)
          <input name="song" type="text" placeholder="YouTube ლინკი" />
        </label>
        <p class="error modal__error" id="add-modal-error" hidden></p>
        <div class="modal__actions">
          <button type="button" class="btn-secondary" id="add-modal-cancel">გაუქმება</button>
          <button type="submit" class="btn-primary" id="add-modal-save">დამატება</button>
        </div>
      </form>
    </div>
  `
  document.body.appendChild(overlay)

  const form = overlay.querySelector('#add-rsvp-form')
  const countSelect = overlay.querySelector('#add-guest-count')
  const namesBox = overlay.querySelector('#add-name-fields')
  const errorEl = overlay.querySelector('#add-modal-error')
  const saveBtn = overlay.querySelector('#add-modal-save')
  const close = () => overlay.remove()

  function renderNameFields(count) {
    const previous = Array.from(namesBox.querySelectorAll('input')).map((input) => input.value)
    namesBox.innerHTML = ''
    for (let i = 1; i <= count; i += 1) {
      const label = document.createElement('label')
      label.innerHTML = `
        ${count === 1 ? 'სახელი და გვარი' : `${i}. სტუმრის სახელი`}
        <input
          name="guestName"
          type="text"
          required
          placeholder="${placeholders[(i - 1) % placeholders.length]}"
        />
      `
      label.querySelector('input').value = previous[i - 1] || ''
      namesBox.appendChild(label)
    }
  }

  renderNameFields(1)
  countSelect.addEventListener('change', () => {
    renderNameFields(Number(countSelect.value || 1))
  })

  overlay.querySelector('#add-modal-cancel').addEventListener('click', close)
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close()
  })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    errorEl.hidden = true

    const fd = new FormData(form)
    const guestCount = Number(fd.get('guestCount') || 0)
    const names = fd
      .getAll('guestName')
      .map((value) => String(value || '').trim())
      .filter(Boolean)
    const attendance = String(fd.get('attendance') || '')
    const song = String(fd.get('song') || '').trim()

    if (!guestCount || names.length !== guestCount || !attendance) {
      errorEl.hidden = false
      errorEl.textContent = 'გთხოვთ, შეავსოთ ყველა სავალდებულო ველი.'
      return
    }

    saveBtn.disabled = true
    saveBtn.textContent = 'ინახება...'
    try {
      await createRsvp({
        name: names.join('\n'),
        guestCount,
        attendance,
        song,
      })
      close()
      await onSaved()
    } catch (error) {
      errorEl.hidden = false
      errorEl.textContent = error.message || 'დამატება ვერ მოხერხდა'
      saveBtn.disabled = false
      saveBtn.textContent = 'დამატება'
    }
  })
}

function openConfirmModal({ title, body, confirmWord, onConfirm }) {
  const overlay = document.createElement('div')
  overlay.className = 'modal-overlay'
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <h2 id="modal-title" class="modal__title">${escapeHtml(title)}</h2>
      <p class="modal__body">${body}</p>
      <p class="modal__hint">დასადასტურებლად ჩაწერეთ: <strong>${escapeHtml(confirmWord)}</strong></p>
      <label class="modal__label">
        დადასტურება
        <input type="text" id="modal-confirm-input" autocomplete="off" />
      </label>
      <p class="error modal__error" id="modal-error" hidden></p>
      <div class="modal__actions">
        <button type="button" class="btn-secondary" id="modal-cancel">გაუქმება</button>
        <button type="button" class="btn-danger" id="modal-confirm" disabled>წაშლა</button>
      </div>
    </div>
  `
  document.body.appendChild(overlay)

  const input = overlay.querySelector('#modal-confirm-input')
  const confirmBtn = overlay.querySelector('#modal-confirm')
  const errorEl = overlay.querySelector('#modal-error')
  const close = () => overlay.remove()

  input.addEventListener('input', () => {
    confirmBtn.disabled = input.value.trim() !== confirmWord
    errorEl.hidden = true
  })

  overlay.querySelector('#modal-cancel').addEventListener('click', close)
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close()
  })

  confirmBtn.addEventListener('click', async () => {
    if (input.value.trim() !== confirmWord) {
      errorEl.hidden = false
      errorEl.textContent = 'დადასტურების ტექსტი არ ემთხვევა.'
      return
    }
    confirmBtn.disabled = true
    confirmBtn.textContent = 'იშლება...'
    try {
      await onConfirm()
      close()
    } catch (error) {
      errorEl.hidden = false
      errorEl.textContent = error.message || 'წაშლა ვერ მოხერხდა'
      confirmBtn.disabled = false
      confirmBtn.textContent = 'წაშლა'
    }
  })

  input.focus()
}

async function renderDashboard() {
  app.innerHTML = `
    <main class="admin">
      <h1 class="admin__title">სტუმრების პასუხები</h1>
      <p class="admin__lead">David & Mariga · RSVP სია</p>
      <div class="panel">
        <p class="empty">იტვირთება...</p>
      </div>
    </main>
  `

  try {
    const rows = await loadRsvps()
    paintDashboard(rows)
  } catch (error) {
    app.innerHTML = `
      <main class="admin">
        <section class="panel">
          <h1 class="admin__title">შეცდომა</h1>
          <p class="error">${escapeHtml(error.message || 'სიის ჩატვირთვა ვერ მოხერხდა')}</p>
          <div class="toolbar" style="margin-top:1rem">
            <button type="button" id="retry">თავიდან ცდა</button>
          </div>
        </section>
      </main>
    `
    document.getElementById('retry')?.addEventListener('click', () => void renderDashboard())
  }
}

function paintDashboard(allRows) {
  let filter = 'all'

  const paint = () => {
    const rows =
      filter === 'yes'
        ? allRows.filter((row) => isYes(row.attendance))
        : filter === 'no'
          ? allRows.filter((row) => !isYes(row.attendance))
          : allRows

    const yesRows = allRows.filter((row) => isYes(row.attendance))
    const noCount = allRows.length - yesRows.length
    const peopleComing = yesRows.reduce((sum, row) => sum + guestCountOf(row), 0)

    app.innerHTML = `
      <main class="admin">
        <h1 class="admin__title">სტუმრების პასუხები</h1>
        <p class="admin__lead">სულ ${allRows.length} პასუხი</p>

        <div class="stats">
          <div class="stat">
            <span class="stat__label">პასუხები</span>
            <span class="stat__value">${allRows.length}</span>
          </div>
          <div class="stat">
            <span class="stat__label">მოვა (ფორმა)</span>
            <span class="stat__value">${yesRows.length}</span>
          </div>
          <div class="stat">
            <span class="stat__label">პერსონები (მოვა)</span>
            <span class="stat__value">${peopleComing}</span>
          </div>
          <div class="stat">
            <span class="stat__label">ვერ მოვა</span>
            <span class="stat__value">${noCount}</span>
          </div>
        </div>

        <div class="toolbar">
          <select id="filter">
            <option value="all" ${filter === 'all' ? 'selected' : ''}>ყველა</option>
            <option value="yes" ${filter === 'yes' ? 'selected' : ''}>მოვა</option>
            <option value="no" ${filter === 'no' ? 'selected' : ''}>ვერ მოვა</option>
          </select>
          <span class="toolbar__grow"></span>
          <button type="button" id="add-rsvp">დამატება</button>
          <button type="button" id="refresh">განახლება</button>
          <button type="button" id="export">CSV</button>
          <button type="button" class="btn-danger-outline" id="clear-all" ${allRows.length === 0 ? 'disabled' : ''}>
            ყველას წაშლა
          </button>
          <button type="button" id="logout">გასვლა</button>
        </div>

        <section class="panel table-wrap">
          ${
            rows.length === 0
              ? '<p class="empty">პასუხები ჯერ არ არის</p>'
              : `
            <table>
              <thead>
                <tr>
                  <th>სახელები</th>
                  <th>პერს.</th>
                  <th>დასწრება</th>
                  <th class="col-song">სიმღერა</th>
                  <th class="col-date">თარიღი</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${rows
                  .map(
                    (row) => `
                  <tr>
                    <td class="name-cell">${namesListHtml(row.name)}</td>
                    <td>${guestCountOf(row)}</td>
                    <td>${attendanceBadge(row.attendance)}</td>
                    <td class="song col-song">${songCell(row.song)}</td>
                    <td class="col-date">${formatDate(row.created_at)}</td>
                    <td>
                      <button
                        type="button"
                        class="btn-row-delete"
                        data-delete-id="${escapeHtml(row.id)}"
                        data-delete-name="${escapeHtml(row.name)}"
                      >
                        წაშლა
                      </button>
                    </td>
                  </tr>
                `,
                  )
                  .join('')}
              </tbody>
            </table>
          `
          }
        </section>
      </main>
    `

    document.getElementById('filter')?.addEventListener('change', (event) => {
      filter = event.target.value
      paint()
    })
    document.getElementById('add-rsvp')?.addEventListener('click', () => {
      openAddModal({ onSaved: () => renderDashboard() })
    })
    document.getElementById('refresh')?.addEventListener('click', () => void renderDashboard())
    document.getElementById('export')?.addEventListener('click', () => exportCsv(rows))
    document.getElementById('logout')?.addEventListener('click', () => {
      sessionStorage.removeItem(SESSION_KEY)
      renderLogin()
    })

    document.getElementById('clear-all')?.addEventListener('click', () => {
      openConfirmModal({
        title: 'ყველა ჩანაწერის წაშლა',
        body: `წაიშლება სულ <strong>${allRows.length}</strong> პასუხი. ეს ქმედება შეუქცევადია.`,
        confirmWord: CONFIRM_ALL,
        onConfirm: async () => {
          await deleteAllRsvps()
          await renderDashboard()
        },
      })
    })

    app.querySelectorAll('[data-delete-id]').forEach((button) => {
      button.addEventListener('click', () => {
        const id = button.getAttribute('data-delete-id')
        const name = button.getAttribute('data-delete-name') || ''
        openConfirmModal({
          title: 'ჩანაწერის წაშლა',
          body: `წაიშლება: <strong>${escapeHtml(name)}</strong>`,
          confirmWord: CONFIRM_ONE,
          onConfirm: async () => {
            await deleteRsvpById(id)
            await renderDashboard()
          },
        })
      })
    })
  }

  paint()
}

if (!supabaseConfigured) {
  renderSetup()
} else if (sessionStorage.getItem(SESSION_KEY) === '1') {
  void renderDashboard()
} else {
  renderLogin()
}
