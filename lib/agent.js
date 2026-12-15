/* ── Sistema de Agentes ──────────────────────────────────── */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync, renameSync } from 'fs';
import { join } from 'path';
import { loadConfig, saveConfig, getAgentsDir } from './config.js';
import { colors, box, successIcon, failIcon, warnIcon, dim, bold, green, cyan, yellow, red, question, confirm, printStatus } from './ui.js';
import { DEFAULT_PROVIDER, DEFAULT_MODEL_FULL } from './version.js';

/* ── Formato ────────────────────────────────────────────── */

export function toEngineFormat(agentConfig) {
  const engine = { ...agentConfig };
  if (agentConfig.provider) engine.provider = agentConfig.provider;
  if (agentConfig.model) engine.model = agentConfig.model;
  if (agentConfig.temperature !== undefined) engine.temperature = agentConfig.temperature;

  if (agentConfig.permission && !agentConfig.tools) {
    const toolMap = {
      bash: 'bash', edit: 'edit', read: 'read', write: 'write',
      glob: 'glob', grep: 'grep', webfetch: 'webfetch', websearch: 'websearch',
      list: 'list'
    };
    engine.tools = Object.entries(agentConfig.permission)
      .filter(([, v]) => v === 'allow')
      .map(([k]) => toolMap[k])
      .filter(Boolean);
  }

  delete engine.mode;
  delete engine.color;
  delete engine.subAgents;
  delete engine.rules;
  return engine;
}

export function fromEngineFormat(engineConfig, meta = {}) {
  return {
    ...engineConfig,
    mode: meta.mode || 'all',
    color: meta.color || '#0055ff'
  };
}

/* ── Validación ─────────────────────────────────────────── */

const VALID_PROVIDERS = ['opencode', 'openai', 'anthropic', 'google', 'groq', 'together', 'openrouter', 'local'];
const VALID_MODES = ['all', 'primary', 'subagent'];
const ALL_TOOLS = ['bash', 'edit', 'read', 'write', 'glob', 'grep', 'webfetch', 'websearch', 'list'];

const DEFAULT_RULES = [
  'Sé conciso, profesional y directo.',
  'Sigue las mejores prácticas del lenguaje que estés usando.',
  'En Termux, usa comandos compatibles con Android.',
  'Nunca expongas API keys o datos sensibles.',
  'Maneja errores y valida inputs siempre.',
  'Para tareas complejas, divídelas en pasos claros.'
];

function validateAgentName(name) {
  if (!name || !name.trim()) return { ok: false, reason: 'Nombre requerido' };
  if (name.length > 64) return { ok: false, reason: 'Máximo 64 caracteres' };
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) return { ok: false, reason: 'Solo letras, números, guiones y guiones bajos' };
  return { ok: true };
}

function validateTemperature(temp) {
  const n = parseFloat(temp);
  if (isNaN(n)) return { ok: false, reason: 'Debe ser un número' };
  if (n < 0 || n > 2) return { ok: false, reason: 'Rango: 0.0 - 2.0' };
  return { ok: true, value: n };
}

/* ── CRUD ────────────────────────────────────────────────── */

export function getAgentsConfig(config) {
  return config.agents || config.agent || {};
}

export function setAgentsConfig(config, agents) {
  if (config.agents !== undefined) config.agents = agents;
  else config.agent = agents;
}

export function listAgents(cwd) {
  const { config, path } = loadConfig(cwd);
  const agents = getAgentsConfig(config);
  const names = Object.keys(agents);

  console.log(box('AGENTES CONFIGURADOS', [], 'cyan'));
  console.log('');

  if (names.length === 0) {
    console.log(`  ${yellow('⚠')} No hay agentes configurados`);
    console.log(`  Usa ${cyan('/create-agent')} para crear uno\n`);
    return;
  }

  for (const name of names) {
    const a = agents[name];
    const toolsList = a.tools || (a.permission ? Object.keys(a.permission) : []);
    const subAgents = a.subAgents || [];

    console.log(`  ${green(bold(name))}`);
    if (a.description) console.log(`    ${dim('Rol:')}        ${a.description}`);
    if (a.provider)    console.log(`    ${dim('Provider:')}   ${a.provider}`);
    if (a.model)       console.log(`    ${dim('Modelo:')}     ${a.model}`);
    if (a.temperature !== undefined) console.log(`    ${dim('Temperatura:')} ${a.temperature}`);
    if (toolsList.length > 0) console.log(`    ${dim('Tools:')}      ${toolsList.join(', ')}`);
    if (a.mode)        console.log(`    ${dim('Modo:')}       ${a.mode}`);
    if (subAgents.length > 0) console.log(`    ${dim('Sub-agentes:')} ${subAgents.join(', ')}`);
    if (a.rules && a.rules.length > 0) console.log(`    ${dim('Reglas:')}     ${a.rules.length} regla(s)`);
    console.log('');
  }

  console.log(dim(`Archivo: ${path}`));
  console.log(dim(`Total: ${names.length} agente(s)\n`));
}

export async function createAgent(cwd) {
  console.log(box('CREAR NUEVO AGENTE', [], 'cyan'));
  console.log('');

  const name = await question(` ${green('?')} Nombre del agente: `);
  const nameCheck = validateAgentName(name);
  if (!nameCheck.ok) {
    console.log(`  ${failIcon()} ${red(nameCheck.reason)}`);
    return;
  }

  const { config } = loadConfig(cwd);
  const agents = getAgentsConfig(config);
  if (agents[name]) {
    console.log(`  ${failIcon()} ${red(`El agente '${name}' ya existe`)}`);
    return;
  }

  const description = await question(` ${green('?')} Descripción/Rol: `);

  console.log(`\n${yellow('Proveedores:')}`);
  const providers = [
    { id: 'opencode',   label: 'OpenCode (Zen)' },
    { id: 'openai',     label: 'OpenAI' },
    { id: 'anthropic',  label: 'Anthropic' },
    { id: 'google',     label: 'Google AI' },
    { id: 'groq',       label: 'Groq' },
    { id: 'together',   label: 'Together AI' },
    { id: 'openrouter', label: 'OpenRouter' },
    { id: 'local',      label: 'Local (ollama, etc.)' }
  ];
  providers.forEach((p, i) => console.log(`  ${cyan(String(i + 1))}) ${p.label}`));
  const pIdx = parseInt(await question(`\n ${green('?')} Proveedor [1]: `)) || 1;
  const provider = providers[Math.max(0, Math.min(pIdx - 1, providers.length - 1))].id;

  const defaultModel = provider === 'opencode' ? DEFAULT_MODEL_FULL
    : provider === 'anthropic' ? 'claude-sonnet-4-20250514'
    : provider === 'openai' ? 'gpt-4o'
    : provider === 'google' ? 'gemini-2.0-flash'
    : provider === 'groq' ? 'llama-3.3-70b-versatile'
    : provider === 'local' ? 'llama3.1'
    : provider === 'openrouter' ? 'auto'
    : provider === 'together' ? 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo'
    : DEFAULT_MODEL_FULL;
  const model = await question(` ${green('?')} Modelo [${defaultModel}]: `) || defaultModel;

  const tempStr = await question(` ${green('?')} Temperatura (0.0-2.0) [0.7]: `);
  let temperature = 0.7;
  if (tempStr) {
    const tempCheck = validateTemperature(tempStr);
    if (!tempCheck.ok) {
      console.log(`  ${warnIcon()} ${yellow(tempCheck.reason + ', usando 0.7')}`);
    } else {
      temperature = tempCheck.value;
    }
  }

  console.log(`\n${yellow('Herramientas (separadas por coma):')}`);
  console.log(`  ${dim('Disponibles: ' + ALL_TOOLS.join(', '))}`);
  const toolsStr = await question(` ${green('?')} Herramientas [todas]: `);
  const tools = toolsStr
    ? toolsStr.split(',').map(t => t.trim()).filter(t => ALL_TOOLS.includes(t))
    : [...ALL_TOOLS];

  if (tools.length === 0) {
    console.log(`  ${warnIcon()} ${yellow('Sin herramientas, usando todas por defecto')}`);
    tools.push(...ALL_TOOLS);
  }

  console.log(`\n${yellow('Modos de operación:')}`);
  const modes = [
    { id: 'all',     desc: 'Puede ejecutar cualquier tarea (autónomo)' },
    { id: 'primary', desc: 'Agente principal con límites controlados' },
    { id: 'subagent', desc: 'Sub-agente, solo responde cuando otro agente lo invoca' }
  ];
  modes.forEach((m, i) => console.log(`  ${cyan(String(i + 1))}) ${bold(m.id)} — ${m.desc}`));
  const mIdx = parseInt(await question(`\n ${green('?')} Modo [1]: `)) || 1;
  const mode = modes[Math.max(0, Math.min(mIdx - 1, modes.length - 1))].id;

  let subAgents = [];
  if (mode !== 'sub') {
    const existingAgents = Object.keys(agents);
    if (existingAgents.length > 0) {
      console.log(`\n${yellow('Sub-agentes (separados por coma, vacío para ninguno):')}`);
      existingAgents.forEach((n, i) => console.log(`  ${cyan(String(i + 1))}) ${n}`));
      const subStr = await question(` ${green('?')} Sub-agentes [ninguno]: `);
      if (subStr) {
        subAgents = subStr.split(',').map(s => s.trim()).filter(s => existingAgents.includes(s));
        if (subAgents.length === 0) {
          console.log(`  ${warnIcon()} ${yellow('Ningún agente válido seleccionado')}`);
        }
      }
    }
  }

  console.log(`\n${yellow('Reglas personalizadas (opcional):')}`);
  console.log(`  ${dim('Una por línea, línea vacía para terminar')}`);
  const rules = [];
  while (true) {
    const r = await question(`  ${cyan('>') }`);
    if (!r) break;
    rules.push(r);
  }

  const colorHex = await question(` ${green('?')} Color HEX (ej: #ff5500) [auto]: `);
  const color = colorHex && /^#[0-9a-fA-F]{3,8}$/.test(colorHex) ? colorHex : undefined;

  const permission = {};
  for (const t of tools) {
    permission[t] = 'allow';
  }

  const agentConfig = {
    description: description || undefined,
    provider,
    model,
    temperature,
    permission,
    mode,
    rules: rules.length > 0 ? rules : DEFAULT_RULES,
    subAgents: subAgents.length > 0 ? subAgents : undefined,
    color: color || undefined
  };

  const { config: cfg, path } = loadConfig(cwd);
  const ag = getAgentsConfig(cfg);
  ag[name] = agentConfig;
  setAgentsConfig(cfg, ag);
  saveConfig(cfg, path);

  const agentsDir = getAgentsDir();
  mkdirSync(agentsDir, { recursive: true });
  writeFileSync(join(agentsDir, `${name}.json`), JSON.stringify(agentConfig, null, 2));

  console.log(`\n  ${successIcon()} ${green(bold(`Agente '${name}' creado exitosamente`))}`);
  console.log(`  ${dim('Config: ' + path)}`);
  console.log(`  ${dim('Usa: opencode --agent ' + name)}\n`);
}

export async function deleteAgent(cwd) {
  const { config, path } = loadConfig(cwd);
  const agents = getAgentsConfig(config);
  const names = Object.keys(agents);

  if (names.length === 0) {
    console.log(`  ${yellow('⚠')} No hay agentes para eliminar`);
    return;
  }

  console.log(box('ELIMINAR AGENTE', [], 'yellow'));
  console.log('');
  names.forEach((n, i) => console.log(`  ${cyan(String(i + 1))}) ${n}`));

  const idx = parseInt(await question(`\n ${green('?')} Número a eliminar: `)) || 0;
  const name = names[idx - 1];
  if (!name) {
    console.log(`  ${failIcon()} ${red('Selección inválida')}`);
    return;
  }

  if (!(await confirm(`¿Eliminar agente '${name}'? Esta acción no se puede deshacer.`, false))) {
    console.log(`  ${dim('Cancelado.')}`);
    return;
  }

  delete agents[name];

  for (const otherName of Object.keys(agents)) {
    const a = agents[otherName];
    if (a.subAgents && Array.isArray(a.subAgents)) {
      a.subAgents = a.subAgents.filter(sa => sa !== name);
      if (a.subAgents.length === 0) delete a.subAgents;
    }
  }

  setAgentsConfig(config, agents);
  saveConfig(config, path);

  const agentFile = join(getAgentsDir(), `${name}.json`);
  if (existsSync(agentFile)) unlinkSync(agentFile);

  console.log(`  ${successIcon()} ${green(`Agente '${name}' eliminado`)}`);
}

export async function renameAgent(cwd) {
  const { config, path } = loadConfig(cwd);
  const agents = getAgentsConfig(config);
  const names = Object.keys(agents);

  if (names.length === 0) {
    console.log(`  ${yellow('⚠')} No hay agentes para renombrar`);
    return;
  }

  console.log(box('RENOMBRAR AGENTE', [], 'cyan'));
  console.log('');
  names.forEach((n, i) => console.log(`  ${cyan(String(i + 1))}) ${n}`));

  const idx = parseInt(await question(`\n ${green('?')} Número a renombrar: `)) || 0;
  const oldName = names[idx - 1];
  if (!oldName) {
    console.log(`  ${failIcon()} ${red('Selección inválida')}`);
    return;
  }

  const newName = await question(` ${green('?')} Nuevo nombre: `);
  const nameCheck = validateAgentName(newName);
  if (!nameCheck.ok) {
    console.log(`  ${failIcon()} ${red(nameCheck.reason)}`);
    return;
  }
  if (agents[newName]) {
    console.log(`  ${failIcon()} ${red(`Ya existe un agente llamado '${newName}'`)}`);
    return;
  }

  agents[newName] = agents[oldName];
  delete agents[oldName];

  for (const otherName of Object.keys(agents)) {
    const a = agents[otherName];
    if (a.subAgents && Array.isArray(a.subAgents)) {
      a.subAgents = a.subAgents.map(sa => sa === oldName ? newName : sa);
    }
  }

  setAgentsConfig(config, agents);
  saveConfig(config, path);

  const oldFile = join(getAgentsDir(), `${oldName}.json`);
  const newFile = join(getAgentsDir(), `${newName}.json`);
  if (existsSync(oldFile)) {
    renameSync(oldFile, newFile);
  }

  console.log(`  ${successIcon()} ${green(`Renombrado '${oldName}' → '${newName}'`)}`);
}

export async function importAgentsFromMarkdown(cwd) {
  const agentsDir = getAgentsDir();
  if (!existsSync(agentsDir)) {
    console.log(`  ${yellow('⚠')} Directorio de agentes no existe: ${agentsDir}`);
    return 0;
  }

  const files = readdirSync(agentsDir).filter(f => f.endsWith('.md'));
  if (files.length === 0) {
    console.log(`  ${yellow('⚠')} No hay archivos .md en ${agentsDir}`);
    return 0;
  }

  const { config, path } = loadConfig(cwd);
  const agents = getAgentsConfig(config);
  let imported = 0;

  for (const file of files) {
    const name = file.replace(/\.md$/, '');
    const content = readFileSync(join(agentsDir, file), 'utf-8');

    const match = content.match(/^---\n([\s\S]*?)\n---\n?/);
    if (!match) continue;

    const frontmatter = {};
    const lines = match[1].split('\n');
    let currentKey = null;
    let inPermissionBlock = false;

    for (const line of lines) {
      if (line.trim() === 'permission:') {
        inPermissionBlock = true;
        currentKey = 'permission';
        frontmatter.permission = {};
        continue;
      }

      if (inPermissionBlock) {
        const pm = line.match(/^\s{2}(\w+):\s*(\w+)/);
        if (pm) {
          frontmatter.permission[pm[1]] = pm[2];
        } else {
          inPermissionBlock = false;
        }
        continue;
      }

      const kv = line.match(/^([\w-]+):\s*(.*)/);
      if (kv) {
        currentKey = kv[1];
        let value = kv[2].replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
        if (value === 'true') value = true;
        else if (value === 'false') value = false;
        else if (/^\d+(\.\d+)?$/.test(value)) value = parseFloat(value);
        frontmatter[currentKey] = value;
      } else if (currentKey && line.startsWith('  ')) {
        if (Array.isArray(frontmatter[currentKey])) {
          frontmatter[currentKey].push(line.trim());
        } else if (typeof frontmatter[currentKey] === 'string') {
          frontmatter[currentKey] += '\n' + line.trim();
        }
      }
    }

    if (frontmatter.tools && typeof frontmatter.tools === 'string') {
      frontmatter.tools = frontmatter.tools.split(',').map(t => t.trim());
    }
    if (frontmatter.subAgents && typeof frontmatter.subAgents === 'string') {
      frontmatter.subAgents = frontmatter.subAgents.split(',').map(s => s.trim());
    }
    if (frontmatter.rules && typeof frontmatter.rules === 'string') {
      frontmatter.rules = frontmatter.rules.split('\n').filter(r => r.trim());
    }

    if (frontmatter.description || frontmatter.model) {
      const agentData = {
        description: frontmatter.description || undefined,
        provider: frontmatter.provider || 'opencode',
        model: frontmatter.model || undefined,
        temperature: typeof frontmatter.temperature === 'number' ? frontmatter.temperature : undefined,
        mode: frontmatter.mode || 'all',
        color: frontmatter.color || undefined,
        tools: frontmatter.tools || (frontmatter.permission
          ? Object.entries(frontmatter.permission)
              .filter(([, v]) => v === 'allow')
              .map(([k]) => k)
          : ['bash', 'edit', 'read']),
        subAgents: frontmatter.subAgents || undefined,
        rules: frontmatter.rules || content.replace(/^---[\s\S]*?---\n?/, '').trim().split('\n').filter(Boolean)
      };

      agents[name] = agentData;
      imported++;

      const agentsDir2 = getAgentsDir();
      mkdirSync(agentsDir2, { recursive: true });
      writeFileSync(join(agentsDir2, `${name}.json`), JSON.stringify(agentData, null, 2));
    }
  }

  if (imported > 0) {
    setAgentsConfig(config, agents);
    saveConfig(config, path);
  }

  return imported;
}

/* ── Sub-agentes ────────────────────────────────────────── */

export function resolveAgentChain(agentName, agents) {
  const chain = [];
  const visited = new Set();
  let current = agentName;

  while (current && !visited.has(current)) {
    visited.add(current);
    const agent = agents[current];
    if (!agent) break;
    chain.push({ name: current, config: agent });
    if (agent.subAgents && Array.isArray(agent.subAgents) && agent.subAgents.length > 0) {
      current = agent.subAgents[0];
    } else {
      break;
    }
  }

  return chain;
}

export function getAgentByName(cwd, name) {
  const { config } = loadConfig(cwd);
  const agents = getAgentsConfig(config);
  return agents[name] || null;
}

export function agentSummary(agent) {
  const parts = [];
  if (agent.provider) parts.push(agent.provider);
  if (agent.model) parts.push(agent.model);
  if (agent.mode) parts.push(agent.mode);
  return parts.join(' · ') || 'sin configurar';
}
