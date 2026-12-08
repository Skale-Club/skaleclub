import { Fragment } from 'react';
import { parseInline } from '@shared/slides/inline';

const LINK_CLASS =
  'text-sky-300 underline decoration-sky-400/60 underline-offset-4 hover:text-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300';

/** Renders slide text through the inline markdown subset (bold, italic, links). */
export function InlineText({ text }: { text: string }) {
  const tokens = parseInline(text);
  return (
    <>
      {tokens.map((token, i) => {
        switch (token.type) {
          case 'bold':
            return <strong key={i} className="font-semibold text-white">{token.text}</strong>;
          case 'italic':
            return <em key={i}>{token.text}</em>;
          case 'link': {
            const external = /^https?:/i.test(token.href);
            return (
              <a
                key={i}
                href={token.href}
                {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className={LINK_CLASS}
              >
                {token.text}
              </a>
            );
          }
          case 'invalid-link':
          case 'text':
          default:
            return <Fragment key={i}>{token.text}</Fragment>;
        }
      })}
    </>
  );
}
