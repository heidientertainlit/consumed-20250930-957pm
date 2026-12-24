-- Witty lines shown after a save. Edit rows here to change them without an app release.
-- Set active = false to switch a line off. Friend comparison lines stay in the app.
create table if not exists public.save_moment_lines (
  id bigint generated always as identity primary key,
  category text not null,
  line text not null,
  active boolean not null default true,
  unique (category, line)
);
alter table public.save_moment_lines enable row level security;
revoke all on public.save_moment_lines from anon, authenticated;
grant select on public.save_moment_lines to anon, authenticated;
drop policy if exists save_moment_lines_read on public.save_moment_lines;
create policy save_moment_lines_read on public.save_moment_lines for select using (true);

insert into public.save_moment_lines (category, line) values
  ('love', 'Consider this a personality trait.'),
  ('love', 'Your taste is showing.'),
  ('love', 'Suddenly, this explains a lot.'),
  ('love', 'Part of your lore now.'),
  ('love', 'A little more of your Entertainment DNA™.'),
  ('notLove', 'Character development.'),
  ('notLove', 'An experience was had.'),
  ('notLove', 'You''ve established a boundary.'),
  ('notLove', 'Your standards remain intact.'),
  ('notLove', 'We all have our limits.'),
  ('finished', 'Added to the cultural résumé.'),
  ('finished', 'Another chapter in your lore.'),
  ('finished', 'A little more context for your personality.'),
  ('finished', 'The plot thickens.'),
  ('want', 'Future personality trait pending.'),
  ('want', 'Ambitious. We like it.'),
  ('want', 'The intentions are there.'),
  ('want', 'Making plans with yourself.'),
  ('current', 'Personality update in progress.'),
  ('current', 'Occupying valuable brain space.'),
  ('current', 'Your current cultural commitment.'),
  ('favorites', 'This explains a lot.'),
  ('favorites', 'A core personality trait.'),
  ('favorites', 'Your cultural hall of fame.'),
  ('favorites', 'Personality, curated.'),
  ('dnf', 'Protecting your peace.'),
  ('dnf', 'A conscious uncoupling.'),
  ('dnf', 'Life''s too short.'),
  ('dnf', 'A person with boundaries.'),
  ('posted', 'You have thoughts.'),
  ('posted', 'A person with opinions.'),
  ('posted', 'Your two cents. Officially spent.'),
  ('posted', 'The people needed to know.'),
  ('posted', 'Opinions, organized.'),
  ('posted', 'Bold of you to put that in writing.'),
  ('saved', 'Saved to your library'),
  ('genre:science fiction', 'A little sci-fi energy.'),
  ('genre:science fiction', 'Sci-fi looks good on you.'),
  ('genre:science fiction', 'Very sci-fi of you.'),
  ('genre:science fiction', 'In your sci-fi element.'),
  ('genre:science fiction', 'A little sci-fi in your DNA.'),
  ('genre:science fiction', 'Speaking fluent sci-fi.'),
  ('genre:science fiction', 'Sci-fi suits you.'),
  ('genre:science fiction', 'A taste for sci-fi.'),
  ('genre:historical drama', 'Born in the wrong century.'),
  ('genre:romantic comedy', 'A little hopeless romantic energy.'),
  ('genre:psychological thriller', 'A little suspicious of everyone now.'),
  ('genre:fantasy', 'Reality is overrated anyway.'),
  ('genre:horror', 'Braver than most.'),
  ('genre:mystery', 'Detective mode activated.'),
  ('genre:true crime', 'Trust issues loading.'),
  ('genre:period romance', 'A sucker for a good slow burn.'),
  ('genre:action', 'A little adrenaline never hurt.'),
  ('genre:documentary', 'Curiosity looks good on you.'),
  ('genre:dystopian', 'A healthy distrust of authority.'),
  ('genre:musical', 'Main character energy.'),
  ('genre:dark comedy', 'A wonderfully questionable sense of humor.')
on conflict (category, line) do nothing;
