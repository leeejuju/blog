import { getPosts, sectionFor } from '../blog';

export async function GET() {
  const posts = await getPosts();
  return Response.json(posts.map((post) => ({
    url: `/blog/${post.id}/`,
    title: post.data.title,
    section: sectionFor(post)?.label ?? '其他',
    description: post.data.description,
    tags: post.data.categories,
  })));
}
