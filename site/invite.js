// Fills in who sent the invite. The name and photo come from another person, so they are only ever set
// as text and as a picture the server has already checked, never as HTML.
const code = location.pathname.split('/')[2] ?? '';
const show = (id) => {
  for (const el of document.querySelectorAll('[data-state]')) el.hidden = el.dataset.state !== id;
};
const load = async () => {
  show('loading');
  if (!/^[A-Za-z0-9]{8,40}$/.test(code)) return show('invalid');
  try {
    const res = await fetch('/api/previewInvite', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data: { code } }),
    });
    const { result } = await res.json();
    if (!res.ok || !result) return show('error');
    if (!result.valid || !result.displayName) return show('invalid');
    const name = result.displayName.trim().split(/\s+/)[0];
    for (const el of document.querySelectorAll('[data-name]')) el.textContent = name;
    document.getElementById('initial').textContent = [...name][0]?.toUpperCase() ?? '';
    if (/^data:image\/(jpeg|png|webp);base64,/.test(result.photoURL ?? '')) {
      document.getElementById('photo').setAttribute('href', result.photoURL);
      document.getElementById('initial').textContent = '';
    }
    const open = document.getElementById('open');
    open.href = `${open.dataset.scheme}://i/${code}`;
    show('valid');
  } catch {
    show('error');
  }
};
document.getElementById('again').addEventListener('click', () => void load());
void load();
