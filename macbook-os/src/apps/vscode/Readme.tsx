import React from 'react';
import { Check } from 'lucide-react';
import { stack } from '../../data/portfolio';

/** README.md rendered the way VS Code's Markdown preview renders it: the tech stack as a tier matrix. */
export const ReadmePreview: React.FC = () => (
  <div className="vsc-md" tabIndex={0}>
    <article className="vsc-md-body">
      <h1>Full-Stack Web3 &amp; Security Stack</h1>
      <p>Tools, languages, and chains I ship production systems with daily.</p>
      <ul>
        <li>
          <strong>Core</strong>: daily production
        </li>
        <li>
          <strong>Working</strong>: ship regularly
        </li>
      </ul>

      <div className="vsc-md-groups">
        {stack.map((group) => (
          <section key={group.label}>
            <h2>{group.label}</h2>
            <blockquote>{group.note}</blockquote>
            <table>
              <thead>
                <tr>
                  <th>Skill</th>
                  <th>Core</th>
                  <th>Working</th>
                </tr>
              </thead>
              <tbody>
                {group.items.map((item) => (
                  <tr key={item.name}>
                    <td>{item.name}</td>
                    <td aria-label={item.tier === 'core' ? 'Core' : undefined}>
                      {item.tier === 'core' && <Check size={14} strokeWidth={2.4} className="vsc-md-check is-core" />}
                    </td>
                    <td aria-label={item.tier !== 'core' ? 'Working' : undefined}>
                      {item.tier !== 'core' && <Check size={14} strokeWidth={2.4} className="vsc-md-check" />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </article>
  </div>
);
