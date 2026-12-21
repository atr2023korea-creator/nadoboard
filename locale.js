// Shared preference for NadoTool and NadoMemo. Auto is represented by absence.
(() => {
  const key = 'nado.ui.locale.v1';
  const languages = [{"code":"ko","model":"ko","native":"한국어","english":"Korean","rtl":false},
    {"code":"en","model":"en","native":"English","english":"English","rtl":false},
    {"code":"ja","model":"ja","native":"日本語","english":"Japanese","rtl":false},
    {"code":"es","model":"es","native":"Español","english":"Spanish","rtl":false},
    {"code":"zh-CN","model":"zh","native":"简体中文","english":"Chinese (China)","rtl":false},
    {"code":"zh-TW","model":"zh","native":"繁體中文","english":"Chinese (Taiwan)","rtl":false},
    {"code":"pt","model":"pt","native":"Português","english":"Portuguese","rtl":false},
    {"code":"fr","model":"fr","native":"Français","english":"French","rtl":false},
    {"code":"de","model":"de","native":"Deutsch","english":"German","rtl":false},
    {"code":"id","model":"id","native":"Indonesia","english":"Indonesian","rtl":false},
    {"code":"th","model":"th","native":"ไทย","english":"Thai","rtl":false},
    {"code":"vi","model":"vi","native":"Tiếng Việt","english":"Vietnamese","rtl":false},
    {"code":"hi","model":"hi","native":"हिन्दी","english":"Hindi","rtl":false},
    {"code":"ar","model":"ar","native":"العربية","english":"Arabic","rtl":true},
    {"code":"ru","model":"ru","native":"Русский","english":"Russian","rtl":false},
    {"code":"it","model":"it","native":"Italiano","english":"Italian","rtl":false},
    {"code":"da","model":"da","native":"Dansk","english":"Danish","rtl":false},
    {"code":"sv","model":"sv","native":"Svenska","english":"Swedish","rtl":false},
    {"code":"fi","model":"fi","native":"Suomi","english":"Finnish","rtl":false},
    {"code":"is","model":"is","native":"Íslenska","english":"Icelandic","rtl":false},
    {"code":"nb","model":"no","native":"Norsk bokmål","english":"Norwegian Bokmål","rtl":false},
    {"code":"af","model":"af","native":"Afrikaans","english":"Afrikaans","rtl":false},
    {"code":"am","model":"am","native":"አማርኛ","english":"Amharic","rtl":false},
    {"code":"ast","model":"ast","native":"Asturianu","english":"Asturian","rtl":false},
    {"code":"az","model":"az","native":"Azərbaycan","english":"Azerbaijani","rtl":false},
    {"code":"ba","model":"ba","native":"Башҡортса","english":"Bashkir","rtl":false},
    {"code":"be","model":"be","native":"Беларуская","english":"Belarusian","rtl":false},
    {"code":"bg","model":"bg","native":"Български","english":"Bulgarian","rtl":false},
    {"code":"bn","model":"bn","native":"বাংলা","english":"Bangla","rtl":false},
    {"code":"br","model":"br","native":"Brezhoneg","english":"Breton","rtl":false},
    {"code":"bs","model":"bs","native":"Bosanski","english":"Bosnian","rtl":false},
    {"code":"ca","model":"ca","native":"Català","english":"Catalan","rtl":false},
    {"code":"ceb","model":"ceb","native":"Cebuano","english":"Cebuano","rtl":false},
    {"code":"cs","model":"cs","native":"Čeština","english":"Czech","rtl":false},
    {"code":"cy","model":"cy","native":"Cymraeg","english":"Welsh","rtl":false},
    {"code":"el","model":"el","native":"Ελληνικά","english":"Greek","rtl":false},
    {"code":"et","model":"et","native":"Eesti","english":"Estonian","rtl":false},
    {"code":"fa","model":"fa","native":"فارسی","english":"Persian","rtl":true},
    {"code":"ff","model":"ff","native":"Fulfulde","english":"Fula","rtl":false},
    {"code":"fy","model":"fy","native":"Frysk","english":"Western Frisian","rtl":false},
    {"code":"ga","model":"ga","native":"Gaeilge","english":"Irish","rtl":false},
    {"code":"gd","model":"gd","native":"Gàidhlig","english":"Scottish Gaelic","rtl":false},
    {"code":"gl","model":"gl","native":"Galego","english":"Galician","rtl":false},
    {"code":"gu","model":"gu","native":"ગુજરાતી","english":"Gujarati","rtl":false},
    {"code":"ha","model":"ha","native":"Hausa","english":"Hausa","rtl":false},
    {"code":"he","model":"he","native":"עברית","english":"Hebrew","rtl":true},
    {"code":"hr","model":"hr","native":"Hrvatski","english":"Croatian","rtl":false},
    {"code":"ht","model":"ht","native":"Kreyòl ayisyen","english":"Haitian Creole","rtl":false},
    {"code":"hu","model":"hu","native":"Magyar","english":"Hungarian","rtl":false},
    {"code":"hy","model":"hy","native":"Հայերեն","english":"Armenian","rtl":false},
    {"code":"ig","model":"ig","native":"Igbo","english":"Igbo","rtl":false},
    {"code":"ilo","model":"ilo","native":"Ilokano","english":"Iloko","rtl":false},
    {"code":"jv","model":"jv","native":"Basa Jawa","english":"Javanese","rtl":false},
    {"code":"ka","model":"ka","native":"Ქართული","english":"Georgian","rtl":false},
    {"code":"kk","model":"kk","native":"Қазақ тілі","english":"Kazakh","rtl":false},
    {"code":"km","model":"km","native":"ខ្មែរ","english":"Khmer","rtl":false},
    {"code":"kn","model":"kn","native":"ಕನ್ನಡ","english":"Kannada","rtl":false},
    {"code":"lb","model":"lb","native":"Lëtzebuergesch","english":"Luxembourgish","rtl":false},
    {"code":"lg","model":"lg","native":"Luganda","english":"Ganda","rtl":false},
    {"code":"ln","model":"ln","native":"Lingála","english":"Lingala","rtl":false},
    {"code":"lo","model":"lo","native":"ລາວ","english":"Lao","rtl":false},
    {"code":"lt","model":"lt","native":"Lietuvių","english":"Lithuanian","rtl":false},
    {"code":"lv","model":"lv","native":"Latviešu","english":"Latvian","rtl":false},
    {"code":"mg","model":"mg","native":"Malagasy","english":"Malagasy","rtl":false},
    {"code":"mk","model":"mk","native":"Македонски","english":"Macedonian","rtl":false},
    {"code":"ml","model":"ml","native":"മലയാളം","english":"Malayalam","rtl":false},
    {"code":"mn","model":"mn","native":"Монгол","english":"Mongolian","rtl":false},
    {"code":"mr","model":"mr","native":"मराठी","english":"Marathi","rtl":false},
    {"code":"ms","model":"ms","native":"Melayu","english":"Malay","rtl":false},
    {"code":"my","model":"my","native":"မြန်မာ","english":"Burmese","rtl":false},
    {"code":"ne","model":"ne","native":"नेपाली","english":"Nepali","rtl":false},
    {"code":"nl","model":"nl","native":"Nederlands","english":"Dutch","rtl":false},
    {"code":"nso","model":"ns","native":"Sesotho sa Leboa","english":"Northern Sotho","rtl":false},
    {"code":"oc","model":"oc","native":"Occitan","english":"Occitan","rtl":false},
    {"code":"or","model":"or","native":"ଓଡ଼ିଆ","english":"Odia","rtl":false},
    {"code":"pa","model":"pa","native":"ਪੰਜਾਬੀ","english":"Punjabi","rtl":false},
    {"code":"pl","model":"pl","native":"Polski","english":"Polish","rtl":false},
    {"code":"ps","model":"ps","native":"پښتو","english":"Pashto","rtl":true},
    {"code":"ro","model":"ro","native":"Română","english":"Romanian","rtl":false},
    {"code":"sd","model":"sd","native":"سنڌي","english":"Sindhi","rtl":true},
    {"code":"si","model":"si","native":"සිංහල","english":"Sinhala","rtl":false},
    {"code":"sk","model":"sk","native":"Slovenčina","english":"Slovak","rtl":false},
    {"code":"sl","model":"sl","native":"Slovenščina","english":"Slovenian","rtl":false},
    {"code":"so","model":"so","native":"Soomaali","english":"Somali","rtl":false},
    {"code":"sq","model":"sq","native":"Shqip","english":"Albanian","rtl":false},
    {"code":"sr","model":"sr","native":"Српски","english":"Serbian","rtl":false},
    {"code":"ss","model":"ss","native":"SiSwati","english":"Swati","rtl":false},
    {"code":"su","model":"su","native":"Basa Sunda","english":"Sundanese","rtl":false},
    {"code":"sw","model":"sw","native":"Kiswahili","english":"Swahili","rtl":false},
    {"code":"ta","model":"ta","native":"தமிழ்","english":"Tamil","rtl":false},
    {"code":"fil","model":"tl","native":"Filipino","english":"Filipino","rtl":false},
    {"code":"tn","model":"tn","native":"Setswana","english":"Tswana","rtl":false},
    {"code":"tr","model":"tr","native":"Türkçe","english":"Turkish","rtl":false},
    {"code":"uk","model":"uk","native":"Українська","english":"Ukrainian","rtl":false},
    {"code":"ur","model":"ur","native":"اردو","english":"Urdu","rtl":true},
    {"code":"uz","model":"uz","native":"O‘zbek","english":"Uzbek","rtl":false},
    {"code":"wo","model":"wo","native":"Wolof","english":"Wolof","rtl":false},
    {"code":"xh","model":"xh","native":"IsiXhosa","english":"Xhosa","rtl":false},
    {"code":"yi","model":"yi","native":"ייִדיש","english":"Yiddish","rtl":true},
    {"code":"yo","model":"yo","native":"Yorùbá","english":"Yoruba","rtl":false},
    {"code":"zu","model":"zu","native":"IsiZulu","english":"Zulu","rtl":false}];
  const names = Object.fromEntries(languages.map(l => [l.code,l.native]));
  const codes = Object.keys(names);
  const auto = ["자동","Automatic","自動","Automático","自动","自動","Automático","Automatique","Automatisch","Otomatis","อัตโนมัติ","Tự động","अपने आप","تلقائي","Автоматически","Automatico","Automatisk","Automatiskt","Automaattinen","Sjálfvirkt","Automatisk","Outomaties","ራስ ሰር","Automáticu","Avtomatik","Автоматик","Аўтаматычна","Автоматично","স্বয়ংক্রিয়","Emgefreek","Automatski","Automàtic","Awtomatiko","Automaticky","Awtomatig","Αυτόματα","Automaatne","خودکار","Auto","Automatysk","Uathoibríoch","Fèin-obrachail","Automático","આપમેળે","Ta atomatik","אוטומטי","Automatski","Otomatik","Automatikus","Ավտոմատ","Akpaaka","Automatiko","Otomatis","ავტომატური","Автоматты","ស្វ័យប្រវត្តិ","ಸ್ವಯಂಚಾಲಿತ","Automatesch","Auto","Auto","ອັດຕະໂນມັດ","Automatiškai","Automātiski","Ho azy","Автоматски","സ്വയമേവ","Автомат","स्वयंचलित","Automatik","အလိုအလျောက်","स्वचालित","Automatisch","Ka go itiriša","Automatic","ସ୍ୱୟଂଚାଳିତ","ਆਪਣੇ ਆਪ","Automatycznie","اتومات","Automat","خودڪار","ස්වයංක්‍රීය","Automaticky","Samodejno","Toos","Automatikisht","Аутоматски","Auto","Otomatis","Otomatiki","தானியங்கி","Awtomatiko","Auto","Otomatik","Автоматично","خودکار","Avtomatik","Auto","Ngokuzenzekelayo","אויטאָמאַטיש","Láìfọwọ́yí","Ngokuzenzakalela"];
  function resolve(tag) {
    const parts = String(tag || '').toLowerCase().split(/[-_]/);
    if (parts[0] === 'zh') return parts.includes('hant') || (!parts.includes('hans') && parts.some(p => ['tw','mo','hk'].includes(p))) ? 'zh-TW' : 'zh-CN';
    if (!/^[a-z]{2,3}$/.test(parts[0])) return '';
    return ({ no:'nb', nn:'nb', tl:'fil', ns:'nso', in:'id', iw:'he', ji:'yi', jw:'jv', cmn:'zh-CN' })[parts[0]] || (codes.includes(parts[0]) ? parts[0] : '');
  }
  function detect() {
    for (const tag of [...(navigator.languages || []), navigator.language]) {
      const code = resolve(tag);
      if (code) return code;
    }
    return 'en';
  }
  const partial = ["am","ast","az","ba","be","br","ceb","cy","ff","fy","ga","gd","gu","ha","ht","hy","ig","ilo","jv","ka","kk","km","kn","lb","lg","ln","lo","mg","mn","my","ne","nso","or","pa","ps","so","ss","su","sw","tn","uz","wo","xh","yi","yo","zu"];
  let local;
  window.addEventListener('storage', e => { if (e.key === key || e.key === null) local = undefined; });
  function read(k) { try { return localStorage.getItem(k); } catch { return null; } }
  function choice() { return local || resolve(read(key)) || 'auto'; }
  const get = () => choice() === 'auto' ? detect() : choice();
  function set(tag) {
    local = resolve(tag) || 'auto';
    try {
      if (local === 'auto') localStorage.removeItem(key);
      else localStorage.setItem(key,local);
      localStorage.removeItem('nado.lang');
    } catch {}
    return get();
  }
  function migrate(old = read('nado.lang')) {
    if (old && !local && !read(key) && resolve(old)) return set(old);
    if (old && read(key)) try { localStorage.removeItem('nado.lang'); } catch {}
    return get();
  }
  function options(select, lang = get()) {
    select.replaceChildren(new Option(auto[codes.indexOf(lang)] || 'Auto','auto'), ...languages.map(l => new Option(l.native+(partial.includes(l.code)?' · + English':''),l.code)));
    select.value = choice();
    select.dir = 'auto';
    select.setAttribute('aria-label','🌐 ' + names[lang]);
    return select;
  }
  const rtl = code => languages.some(l => l.code === code && l.rtl);
  function filter(select, searchString) {
    const clean = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
    const term = clean(searchString);
    for (const option of select.options) {
      const l = languages.find(l => l.code === option.value);
      option.hidden = !!l && !clean([l.native,l.english,l.code,l.model].join(' ')).includes(term);
    }
  }
  window.NadoLocale = { languages, partial, rtl, filter, get, choice, set, migrate, options, codes, resolve, names };
})();
