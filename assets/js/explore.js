const $=id=>document.getElementById(id);
const uiLanguage=localStorage.getItem('musikea-language')||'es';
const brandName='UNBLOCKEDmusic';
const messages={
 es:{searching:'Buscando…',empty:'No hay resultados con esos filtros. Prueba otro género o idioma.',results:n=>n+' resultados. Selecciona una canción para abrirla en UNBLOCKEDmusic.',failed:'No se pudo completar la búsqueda.'},
 en:{searching:'Searching…',empty:'No results with these filters. Try another genre or language.',results:n=>n+' results. Select a song to open it in UNBLOCKEDmusic.',failed:'The search could not be completed.'},
 eu:{searching:'Bilatzen…',empty:'Ez dago emaitzarik iragazki hauekin. Saiatu beste genero edo hizkuntza batekin.',results:n=>'Emaitza '+n+'. Hautatu abesti bat UNBLOCKEDmusicn irekitzeko.',failed:'Ezin izan da bilaketa osatu.'}
};
const t=messages[uiLanguage]||messages.es;
const labels={music:/- topic$|official audio|lyrics|lyric video|music video|audio oficial|videoclip/i,podcast:/podcast|episode|episodio|interview|entrevista|ep\.?\s?\d+/i};
function kind(x){const s=(x.title||'')+' '+(x.author||'');if(labels.podcast.test(s))return'podcast';if(labels.music.test(s))return'music';return x.type==='music'?'music':'video'}
function card(x){const a=document.createElement('a');a.className='explore-card';a.href='index.html?v='+encodeURIComponent(x.videoId||x.id);const im=document.createElement('img');im.loading='lazy';im.src=x.thumbnail||'https://i.ytimg.com/vi/'+(x.videoId||x.id)+'/hqdefault.jpg';im.alt='';const title=document.createElement('strong');title.textContent=x.title||'Untitled';const sub=document.createElement('small');sub.textContent=x.author||'';a.append(im,title,sub);return a}
$('exploreForm').addEventListener('submit',async e=>{e.preventDefault();const query=$('exploreQuery').value.trim(),genre=$('exploreGenre').value,language=$('exploreLanguage').value,type=$('exploreType').value;const terms=[query,genre,language].filter(Boolean).join(' ')||'popular music';$('exploreStatus').textContent=t.searching;$('exploreResults').innerHTML='';try{const r=await fetch('/api/search?q='+encodeURIComponent(terms)+'&mode=video');const data=await r.json();if(!r.ok)throw new Error(data.error||t.failed);const results=(data.results||[]).filter(x=>type==='all'||kind(x)===type);if(!results.length){$('exploreStatus').textContent=t.empty;return}$('exploreStatus').textContent=t.results(results.length);results.forEach(x=>$('exploreResults').append(card(x)))}catch(err){$('exploreStatus').textContent=err.message||t.failed}});
