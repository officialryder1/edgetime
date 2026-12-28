-- An information PDF on the meet's public page: technical manual, prices, directions.
-- It lies beside the banner and the sponsor's logo in the public bucket competition-banners, under the same rules:
-- the meet's managers write, anyone with the address reads. The bucket now takes PDFs, and files up to 5 MB.
alter table public.competitions
  add column info_pdf_path text check (info_pdf_path is null or info_pdf_path like id::text || '/%.pdf');
grant update (info_pdf_path) on public.competitions to authenticated;

update storage.buckets
  set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  where id = 'competition-banners';
