import fs from 'node:fs';
const p = 'client/src/pages/Patrons.jsx';
let s = fs.readFileSync(p, 'utf8');

const swap = (from, to) => {
  if (!s.includes(from)) throw new Error('missing block: ' + from.slice(0, 40));
  s = s.replace(from, to);
};

swap(
`        actions={\n            <Button onClick={() => navigate('/patrons/new')}>\n              <UserPlus className="size-4" aria-hidden="true" />\n              Register patron\n            </Button>\n          }`,
`        actions={\n          <Button onClick={() => navigate('/patrons/new')}>\n            <UserPlus className="size-4" aria-hidden="true" />\n            Register patron\n          </Button>\n        }`,
);

swap(
`                      <Button\n                          size="icon"\n                          variant="ghost"\n                          onClick={() => openEdit(p)}\n                          aria-label={\`Edit \${p.name}\`}\n                          className="size-7 text-ink-muted hover:text-ink"\n                        >\n                          <Pencil className="size-3.5" aria-hidden="true" />\n                        </Button>`,
`                      <Button\n                        size="icon"\n                        variant="ghost"\n                        onClick={() => openEdit(p)}\n                        aria-label={\`Edit \${p.name}\`}\n                        className="size-7 text-ink-muted hover:text-ink"\n                      >\n                        <Pencil className="size-3.5" aria-hidden="true" />\n                      </Button>`,
);

swap(
`                        <Button size="sm" variant="outline" onClick={() => openEdit(p)}>\n                            <Pencil className="size-3.5" aria-hidden="true" />\n                            Edit\n                          </Button>`,
`                        <Button size="sm" variant="outline" onClick={() => openEdit(p)}>\n                          <Pencil className="size-3.5" aria-hidden="true" />\n                          Edit\n                        </Button>`,
);

fs.writeFileSync(p, s, 'utf8');
console.log('indentation fixed');