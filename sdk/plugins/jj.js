// Honeycomb Reference Plugin 2: Jujutsu Commit DAG (jj://)
// Natural 3D DAG axes: X = Sibling Topics (±TOP), Y = Commit Stack (±STK), Z = Change ↔ Files (±DEP).
// Supports multi-select Squash / Rebase / Split / Abandon + Undo, plus portal to lsp://.

import { LIMIT, COMPASS, parseUri, cloneJson } from '../core.js'

const SEED_REPO = {
  repo: 'honeycomb',
  topics: [
    {
      id: 'nav',
      title: 'feat/nav-controls',
      commits: [
        {
          id: 'kqz1', title: 'kqz1 · Plugin SDK', bookmark: 'feat/nav-controls', sub: 'working copy @', status: 'active',
          detail: 'Dual-topology HoneycombEngine + 5 reference plugins + Rocket shell',
          files: [
            { id: 'hub.js', title: 'hub.js', sub: '+95 −32', detail: 'Focus-then-enter + 3D cube overlay', portalUri: 'lsp://honeycomb/fn:computeViews' },
            { id: 'engine.js', title: 'engine.js', sub: '+320 −0', detail: 'Plugin runtime, portals, freezeWhileFocused' },
            { id: 'core.js', title: 'core.js', sub: '+148 −0', detail: 'Axial hex + (1,1,1) cube projection' },
            { id: 'rocket.js', title: 'rocket.js', sub: '+410 −0', detail: 'Domain-agnostic Datastar + Rocket shell' },
          ],
        },
        {
          id: 'mpr4', title: 'mpr4 · 3D cube faces', sub: 'parent −1', status: 'ready',
          detail: 'Draw cube edges over centre hex with all 6 faces labeled + arrows',
          files: [
            { id: 'nav-prototype.nu', title: 'nav-prototype.nu', sub: '+162 −74', detail: 'Single hero cube + 6 labeled faces' },
            { id: 'cube.css', title: 'cube.css', sub: '+44 −12', detail: 'Solid front / dashed back edge tokens' },
          ],
        },
        {
          id: 'twx9', title: 'twx9 · Verb ring fix', sub: 'parent −2', status: 'ready',
          detail: 'Resolve ACT verbs against underlying dataRing & clamp pages on Archive',
          files: [
            { id: 'model.ts', title: 'model.ts', sub: '+38 −11', detail: 'Guarded undoStack + page clamping' },
          ],
        },
        {
          id: 'bvn2', title: 'bvn2 · Base main', bookmark: 'main', sub: 'trunk', status: 'idle',
          detail: 'Honeycomb flake + rule-of-6 census policy',
          files: [
            { id: 'default.nix', title: 'default.nix', sub: '+28 −4', detail: 'Canonical axes, project, lift, rotate' },
            { id: 'census.nix', title: 'census.nix', sub: '+12 −2', detail: 'Rule of 6 directory audit' },
          ],
        },
      ],
    },
    {
      id: 'sse',
      title: 'feat/opencode-sse',
      commits: [
        {
          id: 'zlc7', title: 'zlc7 · http-nu bus', bookmark: 'feat/opencode-sse', sub: 'working copy', status: 'active',
          detail: 'Stream Datastar patch-signals over .bus sub nav',
          files: [
            { id: 'server.nu', title: 'server.nu', sub: '+88 −19', detail: 'SSE endpoint + plugin JSON routes' },
          ],
        },
        {
          id: 'vkm3', title: 'vkm3 · ComposerPill', sub: 'parent −1', status: 'idle',
          detail: 'Bridge OpenCode composer input into Honeycomb panel',
          files: [
            { id: 'pill.tsx', title: 'pill.tsx', sub: '+52 −8', detail: 'Keyboard passthrough in NORMAL mode' },
          ],
        },
      ],
    },
    {
      id: 'xr',
      title: 'exp/cube-shader',
      commits: [
        {
          id: 'pqr3', title: 'pqr3 · Voxel bevels', bookmark: 'exp/cube-shader', sub: 'wip', status: 'open',
          detail: 'WGSL shader for crisp Von Neumann edges in jj-dojo VR',
          files: [
            { id: 'voxel.wgsl', title: 'voxel.wgsl', sub: '+72 −14', detail: 'Distance-field edge anti-aliasing' },
          ],
        },
      ],
    },
  ],
}


export function createJjPlugin(seed = SEED_REPO) {
  const initialSeed = cloneJson(seed)
  let repo = cloneJson(initialSeed)

  const findCommit = (changeId) => {
    for (let ti = 0; ti < repo.topics.length; ti++) {
      const t = repo.topics[ti]
      const ci = t.commits.findIndex((c) => c.id === changeId)
      if (ci >= 0) return { topic: t, topicIdx: ti, commit: t.commits[ci], commitIdx: ci }
    }
    return { topic: repo.topics[0], topicIdx: 0, commit: repo.topics[0].commits[0], commitIdx: 0 }
  }

  const parseJj = (uri) => {
    const { segments } = parseUri(uri)
    // jj://honeycomb -> stack overview (default @ kqz1)
    // jj://honeycomb/kqz1 -> commit view
    // jj://honeycomb/kqz1/hub.js -> file view
    return {
      repoName: segments[0] || repo.repo,
      changeId: segments[1] || null,
      fileId: segments[2] || null,
    }
  }

  return {
    id: 'jj',
    title: 'Jujutsu',
    scheme: 'jj',
    badge: 'JJ',
    rootUri: 'jj://honeycomb/kqz1',
    seatPolicy: { strategy: 'ranked' },

    flower(uri) {
      const { repoName, changeId, fileId } = parseJj(uri)
      const loc = findCommit(changeId || repo.topics[0].commits[0]?.id)
      const { topic, commit } = loc

      const crumbs = [
        { label: `jj:${repoName}`, uri: `jj://${repoName}` },
      ]
      if (changeId && commit) {
        crumbs.push({ label: commit.id, uri: `jj://${repoName}/${commit.id}` })
      }
      if (fileId) {
        crumbs.push({ label: fileId, uri: `jj://${repoName}/${commit.id}/${fileId}` })
      }

      // Overview: all commits across active topic + sibling topic heads
      if (!changeId) {
        const heads = repo.topics.map((t) => ({ topic: t, head: t.commits[0] })).filter((x) => x.head)
        const centre = {
          id: repoName,
          uri: `jj://${repoName}/${topic.commits[0].id}`,
          label: `${repoName} DAG`,
          sub: `${repo.topics.length} topics`,
          sub2: `${repo.topics.reduce((s, t) => s + t.commits.length, 0)} changes`,
          detail: `Jujutsu commit DAG · Tab for 3D Cube (X=Topics, Y=Stack, Z=Files)`,
        }
        const ring = {}
        const items = [...topic.commits.slice(0, 4), ...heads.slice(1).map((h) => h.head)]
        items.slice(0, LIMIT).forEach((c, idx) => {
          ring[COMPASS[idx]] = {
            id: c.id,
            uri: `jj://${repoName}/${c.id}`,
            label: c.title,
            sub: c.bookmark || c.sub,
            status: c.status,
            detail: c.detail,
            meta: { changeId: c.id },
          }
        })
        return { centre, ring, crumbs }
      }

      // File focus view
      if (fileId) {
        const f = commit.files.find((x) => x.id === fileId) || commit.files[0]
        const centre = {
          id: f.id,
          uri: f.portalUri || uri,
          label: f.title,
          sub: f.sub,
          sub2: `${commit.id} · ${topic.title}`,
          detail: f.detail,
          isLeaf: !f.portalUri,
        }
        const ring = {}
        if (f.portalUri) {
          ring.e = {
            id: 'lsp-portal',
            uri: f.portalUri,
            label: 'Inspect Symbol',
            sub: 'computeViews',
            sub2: '↗ lsp://',
            detail: `Cross-domain portal into LSP call graph (${f.portalUri})`,
          }
        }
        ring.w = {
          id: 'back-change',
          uri: `jj://${repoName}/${commit.id}`,
          label: commit.id,
          sub: 'parent change',
          detail: `Return to change ${commit.title}`,
        }
        return { centre, ring, crumbs }
      }

      // Change view: centre is change, petals are changed files + parent/sibling portal
      const centre = {
        id: commit.id,
        uri: commit.files[0]?.portalUri || `jj://${repoName}/${commit.id}/${commit.files[0]?.id || ''}`,
        label: commit.title,
        sub: commit.bookmark || commit.sub,
        sub2: `${commit.files.length} files`,
        status: commit.status,
        detail: `${commit.detail} · Tab for 3D DAG (Y=parent/child, X=sibling topic, Z=files)`,
        meta: { changeId: commit.id },
      }
      const ring = {}
      commit.files.slice(0, 4).forEach((f, idx) => {
        ring[COMPASS[idx]] = {
          id: f.id,
          uri: f.portalUri || `jj://${repoName}/${commit.id}/${f.id}`,
          label: f.title,
          sub: f.sub,
          sub2: f.portalUri ? '↗ lsp://' : 'diff',
          detail: f.detail,
          isLeaf: false,
          meta: { changeId: commit.id, fileId: f.id },
        }
      })
      const parentCommit = topic.commits[loc.commitIdx + 1]
      if (parentCommit) {
        ring.nw = {
          id: parentCommit.id,
          uri: `jj://${repoName}/${parentCommit.id}`,
          label: parentCommit.id,
          sub: 'parent commit',
          detail: `Parent: ${parentCommit.title} — ${parentCommit.detail}`,
          meta: { changeId: parentCommit.id },
        }
      }
      const nextTopic = repo.topics[(loc.topicIdx + 1) % repo.topics.length]
      if (nextTopic && nextTopic.id !== topic.id && nextTopic.commits[0]) {
        ring.ne = {
          id: nextTopic.commits[0].id,
          uri: `jj://${repoName}/${nextTopic.commits[0].id}`,
          label: nextTopic.commits[0].id,
          sub: nextTopic.title,
          detail: `Sibling topic ${nextTopic.title}: ${nextTopic.commits[0].detail}`,
          meta: { changeId: nextTopic.commits[0].id },
        }
      }
      return { centre, ring, crumbs }
    },

    axes(uri) {
      const { repoName, changeId, fileId } = parseJj(uri)
      const loc = findCommit(changeId || repo.topics[0].commits[0]?.id)
      const { topic, topicIdx, commit, commitIdx } = loc

      const prevTopic = repo.topics[(topicIdx - 1 + repo.topics.length) % repo.topics.length]
      const nextTopic = repo.topics[(topicIdx + 1) % repo.topics.length]
      const childCommit = commitIdx > 0 ? topic.commits[commitIdx - 1] : null
      const parentCommit = commitIdx < topic.commits.length - 1 ? topic.commits[commitIdx + 1] : null

      const x = {
        name: 'Topic',
        short: 'TOP',
        plusLabel: 'Next',
        minusLabel: 'Prev',
        minus: prevTopic.id !== topic.id && prevTopic.commits[0]
          ? { label: prevTopic.commits[0].id, sub: prevTopic.title, uri: `jj://${repoName}/${prevTopic.commits[0].id}` }
          : null,
        plus: nextTopic.id !== topic.id && nextTopic.commits[0]
          ? { label: nextTopic.commits[0].id, sub: nextTopic.title, uri: `jj://${repoName}/${nextTopic.commits[0].id}` }
          : null,
      }
      const y = {
        name: 'Stack',
        short: 'STK',
        plusLabel: 'Child',
        minusLabel: 'Parent',
        plus: childCommit ? { label: childCommit.title, sub: 'descendant', uri: `jj://${repoName}/${childCommit.id}` } : null,
        minus: parentCommit ? { label: parentCommit.title, sub: 'ancestor', uri: `jj://${repoName}/${parentCommit.id}` } : null,
      }
      const firstFile = commit.files[0]
      const z = {
        name: 'Files',
        short: 'DEP',
        plusLabel: 'In',
        minusLabel: 'Out',
        minus: fileId
          ? { label: commit.id, sub: 'change', uri: `jj://${repoName}/${commit.id}` }
          : { label: `${repoName} DAG`, sub: 'all topics', uri: `jj://${repoName}` },
        plus: fileId
          ? (firstFile?.portalUri
            ? { label: 'LSP Symbol', sub: '↗ lsp://', uri: firstFile.portalUri, portalScheme: 'lsp' }
            : { label: 'Actions', sub: 'verb ring', openAct: true })
          : (firstFile
            ? { label: firstFile.title, sub: firstFile.portalUri ? '↗ lsp://' : firstFile.sub, uri: firstFile.portalUri || `jj://${repoName}/${commit.id}/${firstFile.id}` }
            : { label: 'Actions', sub: 'verb ring', openAct: true }),
      }

      return {
        anchor: this.flower(uri).centre,
        x,
        y,
        z,
      }
    },

    verbs(_targets, _uri, ctx) {
      return [
        { seat: 'e',  id: 'squash',  label: 'Squash',  sub: 'into parent', tone: 'primary' },
        { seat: 'se', id: 'rebase',  label: 'Rebase',  sub: 'onto main',   tone: 'normal' },
        { seat: 'sw', id: 'split',   label: 'Split',   sub: 'new change',  tone: 'normal' },
        { seat: 'w',  id: 'undo',    label: 'Undo',    sub: 'jj op undo',  tone: 'normal', disabled: !ctx.canUndo },
        { seat: 'nw', id: 'inspect', label: 'Inspect', sub: 'diff stat',   tone: 'normal' },
        { seat: 'ne', id: 'abandon', label: 'Abandon', sub: 'drop change', tone: 'danger' },
      ]
    },

    execute(verbId, targets, uri) {
      const { repoName, changeId } = parseJj(uri)
      const loc = findCommit(changeId || targets[0]?.meta?.changeId || repo.topics[0].commits[0]?.id)
      const snapshot = cloneJson(repo)

      if (verbId === 'squash') {
        const parent = loc.topic.commits[loc.commitIdx + 1]
        if (!parent) return { message: `${loc.commit.id} has no parent commit to squash into` }
        parent.files = [...loc.commit.files, ...parent.files].slice(0, LIMIT)
        parent.detail = `${parent.detail} + squashed ${loc.commit.id}`
        loc.topic.commits.splice(loc.commitIdx, 1)
        return {
          message: `jj squash ${loc.commit.id} → ${parent.id}`,
          navigateTo: `jj://${repoName}/${parent.id}`,
          undoLabel: `jj squash ${loc.commit.id}`,
          undo: () => { repo = snapshot },
        }
      }

      if (verbId === 'split') {
        const newId = `spl${(loc.topic.commits.length + 1)}`
        const splitCommit = {
          id: newId,
          title: `${newId} · Split of ${loc.commit.id}`,
          sub: 'new child',
          status: 'active',
          detail: `Split from ${loc.commit.title}`,
          files: loc.commit.files.slice(0, 1),
        }
        loc.topic.commits.splice(loc.commitIdx, 0, splitCommit)
        return {
          message: `jj split ${loc.commit.id} → created ${newId}`,
          navigateTo: `jj://${repoName}/${newId}`,
          undoLabel: `jj split ${loc.commit.id}`,
          undo: () => { repo = snapshot },
        }
      }

      if (verbId === 'rebase') {
        loc.commit.sub = 'rebased onto main'
        loc.commit.status = 'ready'
        return {
          message: `jj rebase -r ${loc.commit.id} -d main`,
          undoLabel: `jj rebase ${loc.commit.id}`,
          undo: () => { repo = snapshot },
        }
      }

      if (verbId === 'abandon') {
        if (loc.topic.commits.length <= 1) return { message: 'Cannot abandon last change in topic' }
        const next = loc.topic.commits[loc.commitIdx + 1] || loc.topic.commits[0]
        loc.topic.commits.splice(loc.commitIdx, 1)
        return {
          message: `jj abandon ${loc.commit.id}`,
          navigateTo: `jj://${repoName}/${next.id}`,
          undoLabel: `jj abandon ${loc.commit.id}`,
          undo: () => { repo = snapshot },
        }
      }

      return { message: `jj ${verbId} on ${loc.commit.id}` }
    },

    census() {
      const entries = [
        { collection: 'jj/topics', count: repo.topics.length, limit: LIMIT, over: repo.topics.length > LIMIT },
      ]
      for (const t of repo.topics) {
        entries.push({ collection: `jj/${t.id}`, count: t.commits.length, limit: LIMIT, over: t.commits.length > LIMIT })
      }
      return entries
    },

    reset() {
      repo = cloneJson(initialSeed)
    },
  }
}
