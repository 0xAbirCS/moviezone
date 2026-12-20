(() => {
  'use strict';

  const fallbackCountries = [
    ['Any country', ''],
    ['Australia', 'AU'],
    ['Brazil', 'BR'],
    ['Canada', 'CA'],
    ['China', 'CN'],
    ['France', 'FR'],
    ['Germany', 'DE'],
    ['Hong Kong', 'HK'],
    ['India', 'IN'],
    ['Italy', 'IT'],
    ['Japan', 'JP'],
    ['Mexico', 'MX'],
    ['New Zealand', 'NZ'],
    ['Philippines', 'PH'],
    ['Singapore', 'SG'],
    ['South Korea', 'KR'],
    ['Spain', 'ES'],
    ['Taiwan', 'TW'],
    ['Thailand', 'TH'],
    ['Turkey', 'TR'],
    ['United Kingdom', 'GB'],
    ['United States', 'US'],
    ['Vietnam', 'VN']
  ];
  const fallbackLanguages = [
    ['Any language', ''],
    ['Arabic', 'ar'],
    ['Chinese', 'zh'],
    ['Dutch', 'nl'],
    ['English', 'en'],
    ['French', 'fr'],
    ['German', 'de'],
    ['Hindi', 'hi'],
    ['Italian', 'it'],
    ['Japanese', 'ja'],
    ['Korean', 'ko'],
    ['Portuguese', 'pt'],
    ['Russian', 'ru'],
    ['Spanish', 'es'],
    ['Thai', 'th'],
    ['Turkish', 'tr']
  ];
  const fallbackGenres = [
    ['Any genre', ''],
    ['Action', 'action'],
    ['Adventure', 'adventure'],
    ['Animation', 'animation'],
    ['Comedy', 'comedy'],
    ['Crime', 'crime'],
    ['Documentary', 'documentary'],
    ['Drama', 'drama'],
    ['Family', 'family'],
    ['Fantasy', 'fantasy'],
    ['Horror', 'horror'],
    ['Mystery', 'mystery'],
    ['Romance', 'romance'],
    ['Science Fiction', 'science-fiction'],
    ['Thriller', 'thriller']
  ];
  const categories = {
    all: { media: ['movie', 'tv'] },
    movie: { media: ['movie'] },
    tv: { media: ['tv'] },
    anime: { media: ['movie', 'tv'], country: 'JP', genre: 'animation', language: 'ja' },
    'korean-drama': { media: ['tv'], country: 'KR', genre: 'drama', language: 'ko' },
    'chinese-drama': { media: ['tv'], country: 'CN', genre: 'drama', language: 'zh' },
    'japanese-drama': { media: ['tv'], country: 'JP', genre: 'drama', language: 'ja' }
  };
  const WATCHLIST_KEY = 'mz_international_watchlist_v1';
  let metadata = null;
  let activeSearch = null;
  let requestNumber = 0;
  let detailsRequestNumber = 0;
  const detailsCache = new Map();
  let watchlist = [];
  let watchlistAvailable = true;

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function makeSelect(labelText, id, options, className) {
    const label = makeElement('label', 'mz-international-filter-label', labelText);
    const select = makeElement('select', className);
    select.id = id;
    options.forEach(([text, value]) => {
      const option = makeElement('option', '', text);
      option.value = value;
      select.append(option);
    });
    label.append(select);
    return { label, select };
  }

  function genreSlug(name) {
    return String(name).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function replaceOptions(select, options, selectedValue) {
    select.replaceChildren();
    options.forEach(([text, value]) => {
      const option = makeElement('option', '', text);
      option.value = value;
      select.append(option);
    });
    select.value = options.some(([, value]) => value === selectedValue) ? selectedValue : '';
  }

  function createPoster(path, title) {
    if (!path || typeof path !== 'string' || !path.startsWith('/')) {
      const placeholder = makeElement('div', 'mz-international-poster');
      placeholder.setAttribute('aria-hidden', 'true');
      return placeholder;
    }
    const image = makeElement('img', 'mz-international-poster');
    image.src = `https://image.tmdb.org/t/p/w342${path}`;
    image.alt = `Poster for ${title}`;
    image.loading = 'lazy';
    image.addEventListener('error', () => image.remove(), { once: true });
    return image;
  }

  const home = document.getElementById('home');
  if (!home || home.querySelector('[data-mz-international-panel]')) return;

  const section = makeElement('section', 'mz-international');
  section.dataset.mzInternationalPanel = 'true';
  section.setAttribute('aria-labelledby', 'mzInternationalTitle');
  const heading = makeElement('h2', '', 'International discovery');
  heading.id = 'mzInternationalTitle';
  section.append(heading);
  section.append(makeElement(
    'p',
    'mz-international-intro',
    'Explore movies, TV, anime, and Asian dramas. The MovieZone demo works without a token. TMDB metadata is only requested after you provide a token. Tokens are held in memory, not saved.'
  ));

  const form = makeElement('form');
  const queryLabel = makeElement('label', 'mz-international-query', 'Title search (optional)');
  queryLabel.htmlFor = 'mzInternationalQuery';
  const queryInput = makeElement('input');
  queryInput.id = 'mzInternationalQuery';
  queryInput.type = 'search';
  queryInput.maxLength = 100;
  queryInput.placeholder = 'Search movie or TV title';
  queryLabel.append(queryInput);
  form.append(queryLabel);

  const tokenLabel = makeElement('label', 'mz-international-token-label', 'TMDB API Read Access Token (optional)');
  tokenLabel.htmlFor = 'mzInternationalToken';
  const tokenRow = makeElement('div', 'mz-international-token-row');
  const tokenInput = makeElement('input', 'mz-international-token');
  tokenInput.id = 'mzInternationalToken';
  tokenInput.type = 'password';
  tokenInput.autocomplete = 'off';
  tokenInput.spellcheck = false;
  tokenInput.placeholder = 'Paste a TMDB Bearer access token';
  tokenInput.setAttribute('aria-label', 'TMDB API Read Access Token');
  tokenRow.append(tokenInput);
  const submit = makeElement('button', 'mz-international-submit', 'Search TMDB');
  submit.type = 'submit';
  tokenRow.append(submit);
  form.append(tokenLabel, tokenRow);

  const filters = makeElement('div', 'mz-international-filters');
  const category = makeSelect('Content', 'mzInternationalCategory', [
    ['All movies and TV', 'all'],
    ['Movies', 'movie'],
    ['TV shows', 'tv'],
    ['Anime', 'anime'],
    ['Korean dramas', 'korean-drama'],
    ['Chinese dramas', 'chinese-drama'],
    ['Japanese dramas', 'japanese-drama']
  ], 'mz-international-filter');
  const country = makeSelect('Country', 'mzInternationalCountry', fallbackCountries, 'mz-international-filter');
  const genre = makeSelect('Genre', 'mzInternationalGenre', fallbackGenres, 'mz-international-filter');
  const language = makeSelect('Original language', 'mzInternationalLanguage', fallbackLanguages, 'mz-international-filter');
  filters.append(category.label, country.label, genre.label, language.label);
  form.append(filters);
  section.append(form);

  const status = makeElement('p', 'mz-international-status', 'Enter a token to search TMDB, or continue using the MovieZone demo above.');
  status.id = 'mzInternationalStatus';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  section.append(status);
  const results = makeElement('div', 'mz-international-results');
  results.id = 'mzInternationalResults';
  results.setAttribute('aria-live', 'polite');
  section.append(results);
  const more = makeElement('button', 'mz-international-more', 'Load more');
  more.type = 'button';
  more.hidden = true;
  section.append(more);

  const hero = home.querySelector('.hero');
  if (hero) hero.insertAdjacentElement('afterend', section);
  else home.prepend(section);

  const libraryPage = document.getElementById('libraryPage');
  let watchlistShelf = null;
  let watchlistStatus = null;
  let watchlistGrid = null;
  if (libraryPage) {
    watchlistShelf = makeElement('section', 'mz-international-watchlist');
    watchlistShelf.setAttribute('aria-labelledby', 'mzInternationalWatchlistTitle');
    const watchlistHeading = makeElement('h3', '', 'International watchlist');
    watchlistHeading.id = 'mzInternationalWatchlistTitle';
    watchlistStatus = makeElement('p', 'mz-international-watchlist-status');
    watchlistGrid = makeElement('div', 'mz-international-watchlist-grid');
    const libraryGrid = document.getElementById('libraryGrid');
    if (libraryGrid) libraryGrid.insertAdjacentElement('afterend', watchlistShelf);
    else libraryPage.append(watchlistShelf);
    watchlistShelf.append(watchlistHeading, watchlistStatus, watchlistGrid);
  }

  const modal = makeElement('div', 'mz-international-modal');
  modal.hidden = true;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'mzInternationalDialogTitle');
  const dialog = makeElement('div', 'mz-international-dialog');
  const dialogHeader = makeElement('div', 'mz-international-dialog-header');
  const dialogTitle = makeElement('h2', '', 'Title details');
  dialogTitle.id = 'mzInternationalDialogTitle';
  const closeButton = makeElement('button', 'mz-international-close', 'Close');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', 'Close details');
  dialogHeader.append(dialogTitle, closeButton);
  const dialogStatus = makeElement('p', 'mz-international-status');
  dialogStatus.setAttribute('role', 'status');
  const dialogContent = makeElement('div');
  const dialogActions = makeElement('div', 'mz-international-dialog-actions');
  dialog.append(dialogHeader, dialogStatus, dialogContent, dialogActions);
  modal.append(dialog);
  document.body.append(modal);
  function setStatus(message, state) {
    status.textContent = message;
    status.dataset.state = state || 'normal';
  }

  let metadataLoaded = false;

  async function apiGet(path, token, values = {}) {
    const url = new URL(`https://api.themoviedb.org/3/${path}`);
    Object.entries(values).forEach(([key, value]) => {
      if (value !== '' && value !== undefined) url.searchParams.set(key, String(value));
    });
    const response = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }
    });
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error(`TMDB returned an unreadable response for ${path}.`);
    }
    if (!response.ok) {
      throw new Error(data?.status_message || `TMDB returned HTTP ${response.status}.`);
    }
    return data;
  }

  function optionList(records, codeField, nameFields) {
    return records
      .filter(record => typeof record[codeField] === 'string' && record[codeField])
      .map(record => [
        nameFields.map(field => record[field]).find(value => typeof value === 'string' && value.trim()) || record[codeField],
        record[codeField]
      ])
      .sort((a, b) => a[0].localeCompare(b[0]));
  }

  function refreshGenres(selectedValue = genre.select.value) {
    if (!metadata) return;
    const media = categories[category.select.value].media;
    const first = metadata.genres[media[0]];
    const options = first
      .filter(entry => media.every(type => metadata.genres[type].some(other => genreSlug(other.name) === genreSlug(entry.name))))
      .map(entry => [entry.name, genreSlug(entry.name)]);
    const available = options.some(([, value]) => value === selectedValue);
    const choices = [['Any genre', ''], ...options];
    if (selectedValue && !available) {
      const label = fallbackGenres.find(([, value]) => value === selectedValue)?.[0] || selectedValue;
      choices.push([`${label} (not available for selected content)`, selectedValue]);
    }
    replaceOptions(genre.select, choices, selectedValue);
  }

  async function loadMetadata(token) {
    if (metadataLoaded) return;
    const [countryData, languageData, movieGenres, tvGenres] = await Promise.all([
      apiGet('configuration/countries', token, { language: 'en' }),
      apiGet('configuration/languages', token),
      apiGet('genre/movie/list', token, { language: 'en-US' }),
      apiGet('genre/tv/list', token, { language: 'en-US' })
    ]);
    if (
      !Array.isArray(countryData) ||
      !Array.isArray(languageData) ||
      !Array.isArray(movieGenres?.genres) ||
      !Array.isArray(tvGenres?.genres)
    ) {
      throw new Error('TMDB returned incomplete filter configuration.');
    }
    metadata = {
      genres: { movie: movieGenres.genres, tv: tvGenres.genres }
    };
    replaceOptions(country.select, [['Any country', ''], ...optionList(countryData, 'iso_3166_1', ['english_name', 'native_name'])], country.select.value);
    replaceOptions(language.select, [['Any language', ''], ...optionList(languageData, 'iso_639_1', ['english_name', 'name'])], language.select.value);
    refreshGenres();
    metadataLoaded = true;
  }

  function setBusy(busy) {
    submit.disabled = busy;
    queryInput.disabled = busy;
    tokenInput.disabled = busy;
    category.select.disabled = busy;
    country.select.disabled = busy;
    genre.select.disabled = busy;
    language.select.disabled = busy;
  }

  category.select.addEventListener('change', () => {
    const preset = categories[category.select.value] || categories.all;
    country.select.value = preset.country || '';
    language.select.value = preset.language || '';
    if (metadata) refreshGenres(preset.genre || '');
    else genre.select.value = preset.genre || '';
  });

  function makeSearch(token) {
    const selection = categories[category.select.value] || categories.all;
    const requestedGenre = genre.select.value;
    const validMedia = selection.media.filter(media => {
      if (!requestedGenre) return true;
      return metadata.genres[media].some(entry => genreSlug(entry.name) === requestedGenre);
    });
    if (validMedia.length === 0) {
      throw new Error('That genre is not available for the selected content type; no unfiltered request was made.');
    }
    const excluded = selection.media.filter(media => !validMedia.includes(media));
    const genreIds = {};
    validMedia.forEach(media => {
      const match = metadata.genres[media].find(entry => genreSlug(entry.name) === requestedGenre);
      if (match) genreIds[media] = String(match.id);
    });
    return {
      token,
      media: validMedia,
      excluded,
      country: country.select.value,
      language: language.select.value,
      genre: requestedGenre,
      genreIds,
      query: queryInput.value.trim(),
      page: 0,
      totalPages: {}
    };
  }

  function requestUrl(media, search) {
    return `${search.query ? 'search' : 'discover'}/${media}`;
  }

  async function getDetails(media, id, token) {
    const key = `${media}:${id}`;
    if (detailsCache.has(key)) return detailsCache.get(key);
    const detail = await apiGet(`${media}/${encodeURIComponent(id)}`, token, { language: 'en-US' });
    detailsCache.set(key, detail);
    return detail;
  }

  async function mapLimited(items, limit, callback) {
    const output = new Array(items.length);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        output[index] = await callback(items[index], index);
      }
    }));
    return output;
  }

  async function filterSearchResults(media, items, search) {
    let entries = items;
    if (search.country && media === 'movie') {
      entries = await mapLimited(entries, 4, async item => ({
        item,
        detail: await getDetails(media, item.id, search.token)
      }));
      entries = entries.filter(({ detail }) =>
        Array.isArray(detail.production_countries) &&
        detail.production_countries.some(countryEntry => countryEntry.iso_3166_1 === search.country)
      ).map(({ item, detail }) => {
        item.__details = detail;
        return item;
      });
    } else if (search.country && media === 'tv') {
      entries = await mapLimited(entries, 4, async item => {
        if (Array.isArray(item.origin_country)) return item;
        const detail = await getDetails(media, item.id, search.token);
        item.__details = detail;
        return item;
      });
      entries = entries.filter(item => {
        const origins = item.origin_country || item.__details?.origin_country || [];
        return origins.includes(search.country);
      });
    }
    return entries.filter(item => {
      if (search.language && item.original_language !== search.language) return false;
      if (!search.genre) return true;
      const genreId = search.genreIds[media];
      return Boolean(genreId) && Array.isArray(item.genre_ids) && item.genre_ids.map(String).includes(genreId);
    });
  }

  function hasMore(search, page) {
    return search.media.some(media => page < (search.totalPages[media] || 1));
  }

  async function fetchPage(search, page, currentRequest) {
    const responses = await Promise.all(search.media.map(async media => {
      if (page > (search.totalPages[media] || Infinity)) return { media, results: [], totalPages: 0 };
      const endpoint = requestUrl(media, search);
      const query = search.query
        ? { query: search.query, page, include_adult: 'false', language: 'en-US' }
        : {
            page,
            include_adult: 'false',
            language: 'en-US',
            sort_by: 'popularity.desc',
            with_origin_country: search.country,
            with_original_language: search.language,
            with_genres: search.genreIds[media]
          };
      const data = await apiGet(endpoint, search.token, query);
      const totalPages = Math.max(1, Number(data.total_pages) || 1);
      search.totalPages[media] = totalPages;
      const items = Array.isArray(data.results) ? data.results : [];
      return {
        media,
        results: search.query ? await filterSearchResults(media, items, search) : items,
        totalPages
      };
    }));
    if (currentRequest !== requestNumber) return;
    const items = responses.flatMap(({ media, results: entries }) =>
      entries.map(item => ({ ...item, media_type: media }))
    );
    renderResults(items, page > 1);
    search.page = page;
    more.hidden = !hasMore(search, page);
    const excludedText = search.excluded.length
      ? ` ${search.excluded.join(' and ')} omitted because that genre is unavailable.`
      : '';
    const queryText = search.query ? ` for “${search.query}”` : '';
    setStatus(
      items.length
        ? `Showing page ${page}${queryText}.${excludedText}`
        : `No titles matched these filters.${excludedText}`,
      'normal'
    );
  }

  function makeCard(item, watchlistEntry = false) {
    const title = item.title || item.name || 'Untitled';
    const year = (item.release_date || item.first_air_date || '').slice(0, 4);
    const card = makeElement('article', 'mz-international-card');
    card.append(createPoster(item.poster_path, title));
    const body = makeElement('div', 'mz-international-card-body');
    body.append(makeElement('h3', '', title));
    const kind = item.media_type === 'tv' ? 'TV' : 'Movie';
    const rating = Number(item.vote_average) > 0 ? ` · ★ ${Number(item.vote_average).toFixed(1)}` : '';
    body.append(makeElement('p', 'mz-international-meta', `${kind}${year ? ` · ${year}` : ''}${rating}`));
    if (item.overview) body.append(makeElement('p', 'mz-international-overview', item.overview));
    const actions = makeElement('div', 'mz-international-card-actions');
    const detailsButton = makeElement('button', '', 'Details');
    detailsButton.type = 'button';
    detailsButton.addEventListener('click', () => openDetails(item));
    actions.append(detailsButton);
    if (watchlistEntry) {
      const removeButton = makeElement('button', '', 'Remove');
      removeButton.type = 'button';
      removeButton.addEventListener('click', () => {
        try {
          removeFromWatchlist(item);
        } catch (error) {
          if (watchlistStatus) watchlistStatus.textContent = error.message;
        }
      });
      actions.append(removeButton);
    }
    body.append(actions);
    card.append(body);
    return card;
  }

  function renderResults(items, append) {
    if (!append) results.replaceChildren();
    items.forEach(item => results.append(makeCard(item)));
  }

  function readWatchlist() {
    try {
      const raw = localStorage.getItem(WATCHLIST_KEY);
      if (raw === null) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Saved international watchlist has an invalid format.');
      const valid = parsed.every(item =>
        item &&
        ['movie', 'tv'].includes(item.media_type) &&
        Number.isFinite(Number(item.id)) &&
        typeof item.title === 'string'
      );
      if (!valid) throw new Error('Saved international watchlist contains invalid entries.');
      return parsed;
    } catch (error) {
      watchlistAvailable = false;
      if (watchlistStatus) watchlistStatus.textContent = `International watchlist unavailable: ${error.message}`;
      return [];
    }
  }

  function watchKey(item) {
    return `${item.media_type}:${item.id}`;
  }

  function renderWatchlist() {
    if (!watchlistGrid) return;
    watchlistGrid.replaceChildren();
    if (!watchlistAvailable) return;
    watchlist.forEach(item => watchlistGrid.append(makeCard(item, true)));
    if (watchlistStatus) {
      watchlistStatus.textContent = watchlist.length
        ? `${watchlist.length} saved international title${watchlist.length === 1 ? '' : 's'}.`
        : 'Saved international titles appear here. Your existing MovieZone watchlist is unchanged.';
    }
  }

  function saveWatchlist(next) {
    if (!watchlistAvailable) throw new Error('International watchlist storage is unavailable.');
    try {
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
    } catch (error) {
      throw new Error(`Could not save international watchlist: ${error.message}`);
    }
    watchlist = next;
    renderWatchlist();
  }

  function saveToWatchlist(item) {
    const record = {
      media_type: item.media_type,
      id: item.id,
      title: item.title || item.name || 'Untitled',
      poster_path: item.poster_path || '',
      overview: item.overview || '',
      release_date: item.release_date || '',
      first_air_date: item.first_air_date || '',
      vote_average: Number(item.vote_average) || 0,
      original_language: item.original_language || ''
    };
    if (watchlist.some(saved => watchKey(saved) === watchKey(record))) return;
    saveWatchlist([...watchlist, record]);
  }

  function removeFromWatchlist(item) {
    saveWatchlist(watchlist.filter(saved => watchKey(saved) !== watchKey(item)));
  }

  function closeDetails() {
    modal.hidden = true;
    document.removeEventListener('keydown', onDialogKeydown);
    if (modal.previousFocus && modal.previousFocus.isConnected) modal.previousFocus.focus();
  }

  function onDialogKeydown(event) {
    if (event.key === 'Escape') closeDetails();
    if (event.key === 'Tab') {
      const focusable = [...dialog.querySelectorAll('button:not([disabled])')];
      if (focusable.length === 0) {
        event.preventDefault();
        closeButton.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function showDetails(item, detail) {
    const title = detail.title || detail.name || item.title || item.name || 'Title details';
    dialogTitle.textContent = title;
    dialogStatus.textContent = '';
    dialogStatus.dataset.state = 'normal';
    dialogContent.replaceChildren();
    dialogActions.replaceChildren();
    const details = makeElement('div', 'mz-international-details');
    details.append(createPoster(detail.poster_path || item.poster_path, title));
    const copy = makeElement('div', 'mz-international-detail-copy');
    const fields = [
      ['Type', item.media_type === 'tv' ? 'TV show' : 'Movie'],
      ['Original language', detail.original_language || item.original_language],
      ['Country', (detail.production_countries || []).map(entry => entry.name).join(', ') || (detail.origin_country || []).join(', ')],
      ['Genres', (detail.genres || []).map(entry => entry.name).join(', ')],
      ['Release date', detail.release_date || detail.first_air_date],
      ['Last air date', detail.last_air_date],
      ['Runtime', detail.runtime ? `${detail.runtime} minutes` : (detail.episode_run_time || []).join(', ') + (detail.episode_run_time?.length ? ' minutes per episode' : '')],
      ['Seasons', detail.number_of_seasons],
      ['Episodes', detail.number_of_episodes],
      ['Status', detail.status]
    ];
    fields.forEach(([label, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        const paragraph = makeElement('p');
        paragraph.append(makeElement('strong', '', `${label}: `), document.createTextNode(String(value)));
        copy.append(paragraph);
      }
    });
    if (detail.overview || item.overview) copy.append(makeElement('p', '', detail.overview || item.overview));
    details.append(copy);
    dialogContent.append(details);
    const saveButton = makeElement('button', 'mz-international-save');
    saveButton.type = 'button';
    const saved = watchlist.some(entry => watchKey(entry) === watchKey(item));
    saveButton.textContent = saved ? 'Remove from international watchlist' : 'Add to international watchlist';
    saveButton.disabled = !watchlistAvailable;
    saveButton.addEventListener('click', () => {
      try {
        if (watchlist.some(entry => watchKey(entry) === watchKey(item))) removeFromWatchlist(item);
        else saveToWatchlist({ ...item, ...detail });
        showDetails(item, detail);
      } catch (error) {
        dialogStatus.textContent = error.message;
        dialogStatus.dataset.state = 'error';
      }
    });
    dialogActions.append(saveButton);
  }

  async function openDetails(item) {
    modal.previousFocus = document.activeElement;
    modal.hidden = false;
    dialogTitle.textContent = item.title || item.name || 'Title details';
    dialogContent.replaceChildren();
    dialogActions.replaceChildren();
    dialogStatus.textContent = 'Loading title details…';
    dialogStatus.dataset.state = 'normal';
    closeButton.focus();
    document.addEventListener('keydown', onDialogKeydown);
    const currentDetailsRequest = ++detailsRequestNumber;
    const token = activeSearch && activeSearch.token;
    try {
      const cached = detailsCache.get(`${item.media_type}:${item.id}`);
      const detail = cached || (token ? await getDetails(item.media_type, item.id, token) : item);
      if (currentDetailsRequest !== detailsRequestNumber || modal.hidden) return;
      showDetails(item, detail);
    } catch (error) {
      if (currentDetailsRequest === detailsRequestNumber) {
        dialogStatus.textContent = `Could not load details: ${error.message}`;
        dialogStatus.dataset.state = 'error';
      }
    }
  }

  closeButton.addEventListener('click', closeDetails);
  modal.addEventListener('click', event => {
    if (event.target === modal) closeDetails();
  });
  watchlist = readWatchlist();
  renderWatchlist();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const token = tokenInput.value.trim();
    tokenInput.value = '';
    if (!token) {
      setStatus('A TMDB API Read Access Token is required to fetch international metadata.', 'error');
      return;
    }
    if (queryInput.value.trim().length > 100) {
      setStatus('Title search must be 100 characters or fewer.', 'error');
      return;
    }
    setBusy(true);
    more.hidden = true;
    setStatus('Loading TMDB filters and titles…');
    try {
      await loadMetadata(token);
      const search = makeSearch(token);
      activeSearch = search;
      const currentRequest = ++requestNumber;
      results.replaceChildren();
      await fetchPage(search, 1, currentRequest);
    } catch (error) {
      setStatus(`Could not load TMDB metadata: ${error.message}`, 'error');
    } finally {
      setBusy(false);
    }
  });

  more.addEventListener('click', async () => {
    if (!activeSearch || more.disabled) return;
    const currentRequest = ++requestNumber;
    more.disabled = true;
    setStatus('Loading more titles from TMDB…');
    try {
      await fetchPage(activeSearch, activeSearch.page + 1, currentRequest);
    } catch (error) {
      if (currentRequest === requestNumber) setStatus(`Could not load more TMDB metadata: ${error.message}`, 'error');
    } finally {
      more.disabled = false;
    }
  });
})();
