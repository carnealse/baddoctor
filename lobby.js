const code = document.querySelector('#code')
const query = new URLSearchParams(location.search)
const invite = query.get('room')
if (/^[A-Za-z]{4}$/.test(invite || '')) code.value = invite.toUpperCase()
code.addEventListener('input', () => {
  code.value = code.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0,4)
  code.setCustomValidity('')
})
code.addEventListener('invalid', () => code.setCustomValidity('Enter the four letters on the host’s screen.'))
document.querySelector('form').onsubmit = event => {
  event.preventDefault()
  location.assign('/bad-doctor?room=' + code.value.toUpperCase())
}
for (const button of document.querySelectorAll('[data-open]')) {
  button.onclick = () => document.getElementById(button.dataset.open).showModal()
}
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect()
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close()
    }
  })
}
