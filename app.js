// ==========================================
// 1. CONFIGURACIÓN DE SUPABASE
// ==========================================
const SUPABASE_URL = 'https://vjtolqftrojoxtrnsfko.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_qxn8l93dVm2qD9dP2b9xgQ_bv1wAYDR';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ==========================================
// 2. UTILIDADES Y ALGORITMO DE ALEATORIEDAD REAL
// ==========================================
function generateToken() {
  const array = new Uint8Array(12);
  crypto.getRandomValues(array);
  return Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Permutación sin puntos fijos (Derangement): aleatoriedad real sin auto-asignación
function drawSecretSanta(names) {
  let receivers;
  let hasSelfMatch;
  do {
    receivers = shuffle(names);
    hasSelfMatch = names.some((giver, idx) => giver === receivers[idx]);
  } while (hasSelfMatch);

  return names.map((giver, idx) => ({
    giver,
    receiver: receivers[idx],
    token: generateToken()
  }));
}

function showView(viewId) {
  ['view-loading', 'view-create', 'view-links', 'view-reveal'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById(viewId).classList.remove('hidden');
}

// ==========================================
// 3. LÓGICA DE INICIO (ENRUTAMIENTO POR URL)
// ==========================================
window.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('t');

  if (token) {
    await loadParticipantView(token);
  } else {
    showView('view-create');
  }
});

// ==========================================
// 4. LÓGICA PARA CREAR GRUPO Y SORTEAR
// ==========================================
const participantsList = document.getElementById('participants-list');

document.getElementById('btn-add-participant').addEventListener('click', () => {
  const count = participantsList.querySelectorAll('.participant-input').length + 1;
  const row = document.createElement('div');
  row.className = 'participant-row';
  row.innerHTML = `
    <input type="text" class="participant-input" placeholder="Nombre ${count}" />
    <button type="button" class="btn-remove" title="Quitar">✕</button>
  `;
  row.querySelector('.btn-remove').addEventListener('click', () => row.remove());
  participantsList.appendChild(row);
});

document.getElementById('btn-create-draw').addEventListener('click', async () => {
  const errorEl = document.getElementById('create-error');
  errorEl.classList.add('hidden');

  const groupName = document.getElementById('group-name').value.trim();
  const groupBudget = document.getElementById('group-budget').value.trim();
  const inputs = Array.from(document.querySelectorAll('.participant-input'));
  const names = inputs.map(i => i.value.trim()).filter(n => n !== '');

  // Validaciones
  if (!groupName) {
    errorEl.textContent = 'Escribe un nombre para el grupo.';
    errorEl.classList.remove('hidden');
    return;
  }
  if (names.length < 3) {
    errorEl.textContent = 'Agrega al menos 3 participantes.';
    errorEl.classList.remove('hidden');
    return;
  }
  const uniqueNames = new Set(names.map(n => n.toLowerCase()));
  if (uniqueNames.size !== names.length) {
    errorEl.textContent = 'Hay nombres repetidos. Diferéncialos (ej. Juan P. y Juan M.).';
    errorEl.classList.remove('hidden');
    return;
  }

  const btnCreate = document.getElementById('btn-create-draw');
  btnCreate.disabled = true;
  btnCreate.textContent = 'Sorteando y guardando...';

  try {
    // 1. Guardar grupo en Supabase
    const { data: groupData, error: groupError } = await db
      .from('groups')
      .insert([{ name: groupName, budget: groupBudget || null }])
      .select()
      .single();

    if (groupError) throw groupError;

    // 2. Realizar sorteo aleatorio real
    const pairs = drawSecretSanta(names);

    // 3. Guardar participantes con sus tokens en Supabase
    const rowsToInsert = pairs.map(p => ({
      group_id: groupData.id,
      name: p.giver,
      token: p.token,
      assigned_to_name: p.receiver
    }));

    const { error: partError } = await db
      .from('participants')
      .insert(rowsToInsert);

    if (partError) throw partError;

    // 4. Mostrar pantalla con los enlaces individuales
    renderLinksView(groupName, groupBudget, pairs);

  } catch (err) {
    console.error(err);
    errorEl.textContent = 'Error al conectar con la base de datos. Revisa tus credenciales en app.js.';
    errorEl.classList.remove('hidden');
  } finally {
    btnCreate.disabled = false;
    btnCreate.textContent = '🎲 Realizar Sorteo y Generar Links';
  }
});

function renderLinksView(groupName, groupBudget, pairs) {
  document.getElementById('created-group-title').textContent = `🎉 ${groupName}`;
  document.getElementById('created-group-budget').textContent = groupBudget
    ? `Presupuesto sugerido: ${groupBudget}`
    : 'Sin presupuesto definido';

  const baseUrl = window.location.origin + window.location.pathname;
  const container = document.getElementById('links-container');
  container.innerHTML = '';

  pairs.forEach(p => {
    const personalLink = `${baseUrl}?t=${p.token}`;
    const waText = encodeURIComponent(
      `¡Hola ${p.giver}! 🎁 Ya se realizó el sorteo de Amigo Secreto para *${groupName}*. Abre tu enlace privado para descubrir a quién te toca regalarle: ${personalLink}`
    );

    const item = document.createElement('div');
    item.className = 'link-item';
    item.innerHTML = `
      <strong>${p.giver}</strong>
      <div class="link-actions">
        <button type="button" class="btn-small btn-copy">Copiar</button>
        <a href="https://wa.me/?text=${waText}" target="_blank" class="btn-small btn-wa">WhatsApp</a>
      </div>
    `;

    const copyBtn = item.querySelector('.btn-copy');
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(personalLink);
      copyBtn.textContent = '¡Copiado!';
      setTimeout(() => (copyBtn.textContent = 'Copiar'), 2000);
    });

    container.appendChild(item);
  });

  showView('view-links');
}

document.getElementById('btn-new-from-links').addEventListener('click', () => {
  window.location.href = window.location.pathname;
});

// ==========================================
// 5. LÓGICA PARA REVELAR AMIGO SECRETO
// ==========================================
async function loadParticipantView(token) {
  try {
    const { data, error } = await db
      .from('participants')
      .select('id, name, assigned_to_name, revealed, groups(name, budget)')
      .eq('token', token)
      .single();

    if (error || !data) {
      alert('Enlace inválido o el sorteo no existe.');
      window.location.href = window.location.pathname;
      return;
    }

    document.getElementById('reveal-group-name').textContent = data.groups.name;
    document.getElementById('reveal-greeting').textContent = `¡Hola, ${data.name}!`;
    document.getElementById('reveal-budget').textContent = data.groups.budget
      ? `Presupuesto sugerido: ${data.groups.budget}`
      : '';
    document.getElementById('target-name').textContent = data.assigned_to_name;

    // Si ya lo había abierto antes, lo mostramos directo o permitimos verlo de nuevo
    if (data.revealed) {
      document.getElementById('reveal-box-closed').classList.add('hidden');
      document.getElementById('reveal-box-opened').classList.remove('hidden');
    } else {
      document.getElementById('btn-reveal').addEventListener('click', async () => {
        document.getElementById('reveal-box-closed').classList.add('hidden');
        document.getElementById('reveal-box-opened').classList.remove('hidden');

        // Marcar como visto en la base de datos
        await db
          .from('participants')
          .update({ revealed: true })
          .eq('id', data.id);
      });
    }

    showView('view-reveal');
  } catch (err) {
    console.error(err);
    alert('Ocurrió un error al cargar tu sorteo.');
  }
}