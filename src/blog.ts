import { getCollection, type CollectionEntry } from 'astro:content';
import { SECTIONS } from './consts';

export type Post = CollectionEntry<'blog'>;

export function sectionFor(post: Post) {
  return SECTIONS.find((section) => section.id === post.data.section?.toLowerCase());
}

// Keep each label in one URL segment, even for tags such as C/C++.
export function tagSlug(tag: string) {
  return tag.replace(/[^\p{L}\p{N}_]/gu, char =>
    char === ' ' ? '-' : '~' + char.codePointAt(0)!.toString(16) + '~',
  );
}

export function tagUrl(tag: string) {
  return '/tags/' + encodeURIComponent(tagSlug(tag)) + '/';
}

export async function getPosts() {
  return (await getCollection('blog')).sort(
    (a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime(),
  );
}

export function getTags(posts: Post[]) {
  const tags = new Map<string, number>();
  for (const post of posts) {
    for (const tag of post.data.categories) tags.set(tag, (tags.get(tag) ?? 0) + 1);
  }
  return [...tags].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
}
