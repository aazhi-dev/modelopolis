export const onRequestGet: PagesFunction = async () => {
  return Response.json({ ok: true, service: 'modelopolis', ts: Date.now() });
};
