import React from 'react';

/**
 * Renders rich HTML content authored in the Admin RichTextEditor with consistent
 * Matina typography for headings, lists, links, blockquotes, images, and tables.
 */
export function RichHtmlContent({
  html,
  className = '',
}: {
  html: string;
  className?: string;
}) {
  return (
    <div
      className={`text-sm leading-relaxed text-charcoal/85 [&_a]:text-terracotta [&_a]:underline [&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:border-terracotta [&_blockquote]:pl-4 [&_blockquote]:italic [&_h1]:mt-6 [&_h1]:font-serif [&_h1]:text-3xl [&_h1]:font-medium [&_h2]:mt-6 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-medium [&_h3]:mt-4 [&_h3]:font-serif [&_h3]:text-xl [&_h3]:font-medium [&_hr]:my-6 [&_hr]:border-cream [&_img]:my-4 [&_img]:max-w-full [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_strong]:font-semibold [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-cream [&_td]:px-3 [&_td]:py-1.5 [&_th]:border [&_th]:border-cream [&_th]:bg-stone/40 [&_th]:px-3 [&_th]:py-1.5 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
