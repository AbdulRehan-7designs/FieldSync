-- PS 1803 requires traditional landraces and released cultivars to be classified
-- and reported separately. Apply this migration once in the Supabase SQL editor
-- on databases created before 2026-11-28.

begin;

alter table public.crop_varieties
  drop constraint if exists crop_varieties_category_check;

alter table public.crop_varieties
  add constraint crop_varieties_category_check
  check (
    category in (
      'Landrace',
      'Farmer Variety',
      'Wild Relative',
      'Released Cultivar',
      'Improved Variety',
      'Unclassified'
    )
  );

-- Every 'Farmer Variety' record currently in the catalog is documented with an
-- institutional breeding/release reference and is not a farmer-conserved landrace.
update public.crop_varieties
set category = 'Released Cultivar'
where category = 'Farmer Variety'
  and lower(name) in (
    'aathira', 'c-306', 'co-9', 'cs-56', 'dhbh-87', 'gpu-67',
    'gujarat bajra hybrid-1', 'gujarat mustard-3', 'hd-2967', 'hhb-67 improved',
    'ipm-02-14', 'jalpriya', 'jts-8', 'kalinga iii', 'kiran', 'krl-210', 'lok-1',
    'lunishree', 'meha', 'pkv-nt-11', 'pant lobia-4', 'pratap urd-1', 'pusa vishal',
    'raj-3765', 'sahbhagi dhan', 'shalimar rice-1', 'swarna-sub1', 'vl gehun 907',
    'vl mandua 352'
  );

-- Pokkali, Kalanamak, Navara and Getu remain 'Landrace'.

commit;

select category, count(*) from public.crop_varieties group by category order by 2 desc;