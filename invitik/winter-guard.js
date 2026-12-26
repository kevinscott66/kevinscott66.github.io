(() => {
  const params=new URLSearchParams(location.search);
  const card=params.has('tgWebAppStartParam')||location.hash.startsWith('#ny=');
  if(!card && !params.has('newyear')) return;
  const policy=document.createElement('meta');
  policy.httpEquiv='Content-Security-Policy';
  policy.content="default-src 'self'; base-uri 'none'; script-src 'self'; object-src 'none'; form-action 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'";
  document.head.append(policy);
  if(card){
    const tag=document.createElement('meta');
    tag.name="robots";
    tag.content="noindex,nofollow,noarchive";
    document.head.append(tag);
  }
  if(params.has('tgWebAppStartParam')){
    const hash=new URLSearchParams(location.hash.slice(1));
    hash.set('tgWebAppStartParam',params.get('tgWebAppStartParam'));
    history.replaceState(null,'',location.pathname+'?newyear#'+hash);
  }
})();
