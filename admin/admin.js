const find = selector => document.querySelector(selector);
const login = find('#login');
const editor = find('#editor');
const save = find('#save');
const publish = find('#publish');
const logout = find('#logout');
const statusLine = find('#status');
let token, path, revision, etag, content;
let dirty = false;

async function request(route, method = 'GET', body, headers = {}) {
  const response = await fetch('/api/v1/' + route, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
      ...headers
    },
    body: JSON.stringify(body)
  });
  if (response.status === 204) return;
  if (response.status === 429) throw new Error('Too many attempts. Try again in 15 minutes.');
  const { data, error } = await response.json();
  if (!response.ok) {
    if (response.status === 401 && token) {
      token = null;
      login.hidden = false;
      editor.hidden = logout.hidden = true;
      throw new Error('Session expired. Sign in again to continue editing.');
    }
    const issue = error?.details?.[0];
    throw new Error(issue ? issue.path + ' ? ' + issue.message : error?.message || 'Request failed');
  }
  if (route.endsWith('/draft')) etag = response.headers.get('ETag');
  return data;
}

async function run(action) {
  statusLine.textContent = '';
  editor.inert = login.inert = logout.disabled = true;
  try {
    await action();
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    editor.inert = login.inert = logout.disabled = false;
    publish.disabled = dirty;
  }
}

const label = key => key.replace(/([A-Z])/g, ' $1').replaceAll('-', ' ').replace(/^./, c => c.toUpperCase());

function fields(parent, object) {
  for (const [key, value] of Object.entries(object)) {
    const name = Array.isArray(object) ? 'Item ' + (Number(key) + 1) : label(key);
    if (typeof value === 'object') {
      const group = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = name;
      group.append(title);
      fields(group, value);
      parent.append(group);
      continue;
    }
    const wrapper = document.createElement('label');
    wrapper.textContent = name;
    const input = document.createElement(typeof value === 'string' && value.length > 70 ? 'textarea' : 'input');
    if (typeof value === 'number') input.type = 'number';
    input.value = value;
    input.oninput = () => {
      object[key] = input.type === 'number' ? input.valueAsNumber : input.value;
      dirty = publish.disabled = true;
      statusLine.textContent = 'Unsaved changes. Save the draft before publishing.';
    };
    wrapper.append(input);
    parent.append(wrapper);
  }
}

function renderEditor() {
  const nav = find('nav');
  nav.replaceChildren();
  const { hero, ...sections } = content.landing;
  for (const [key, section] of Object.entries({ hero, ...sections, SEO: content.seo })) {
    const button = document.createElement('button');
    button.textContent = key === 'SEO' ? key : label(key);
    button.onclick = () => {
      nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
      button.setAttribute('aria-current', 'true');
      find('h2').textContent = button.textContent;
      find('#fields').replaceChildren();
      fields(find('#fields'), section);
    };
    nav.append(button);
  }
  nav.firstChild.click();
}

login.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const session = await request('auth/login', 'POST', Object.fromEntries(new FormData(login)));
    token = session.accessToken;
    login.reset();
    if (!content) {
      const home = await request('content/home');
      path = 'content/pages/' + home.id;
      const draft = await request(path + '/draft');
      revision = draft.revision;
      content = draft.content;
      renderEditor();
    }
    login.hidden = true;
    editor.hidden = logout.hidden = false;
    statusLine.textContent = dirty ? 'Unsaved changes' : 'Draft revision ' + revision;
  });
};

save.onclick = () => run(async () => {
  const draft = await request(path + '/draft', 'PUT', content, { 'If-Match': etag });
  revision = draft.revision;
  dirty = false;
  statusLine.textContent = 'Draft saved. The public site is unchanged.';
});

publish.onclick = () => {
  if (dirty || !confirm('Publish the saved homepage to all visitors?')) return;
  run(async () => {
    const page = await request(path + '/publish', 'POST', { expectedRevision: revision });
    statusLine.textContent = 'Published homepage version ' + page.version;
  });
};

logout.onclick = () => {
  if (dirty && !confirm('Discard unsaved changes and sign out?')) return;
  run(async () => {
    await request('auth/logout', 'POST');
    dirty = false;
    location.reload();
  });
};
window.onbeforeunload = event => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = true;
  }
};
