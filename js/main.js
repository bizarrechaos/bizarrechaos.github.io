(() => {
  'use strict';

  // 1. Code blocks: wrapper + language badge + pinned Copy button
  const detectLang = (pre) => {
    const sources = [
      pre.closest('[class*="language-"]'),
      pre.querySelector('code[class*="language-"]'),
      pre
    ];
    for (const el of sources) {
      if (!el || !el.className) continue;
      const m = el.className.match(/language-([a-z0-9_+-]+)/i);
      if (m && m[1] && m[1] !== 'plaintext') return m[1];
    }
    return 'code';
  };

  const copyText = (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy') ? resolve() : reject();
      } catch (err) {
        reject(err);
      } finally {
        ta.remove();
      }
    });
  };

  document.querySelectorAll('pre').forEach((pre) => {
    if (pre.closest('.code-block')) return;
    const wrap = document.createElement('div');
    wrap.className = 'code-block';

    const header = document.createElement('div');
    header.className = 'code-header';

    const lang = document.createElement('span');
    lang.className = 'code-lang';
    lang.textContent = detectLang(pre);

    const btn = document.createElement('button');
    btn.className = 'copy-btn';
    btn.type = 'button';
    btn.textContent = 'Copy';
    btn.setAttribute('aria-label', 'Copy code to clipboard');
    btn.addEventListener('click', () => {
      const code = pre.querySelector('code');
      const text = (code ? code.innerText : pre.innerText).trim();
      copyText(text).then(() => {
        btn.textContent = 'Copied!';
        btn.classList.add('is-copied');
        setTimeout(() => {
          btn.textContent = 'Copy';
          btn.classList.remove('is-copied');
        }, 1600);
      }).catch(() => {
        btn.textContent = 'Failed';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
      });
    });

    header.appendChild(lang);
    header.appendChild(btn);

    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(header);
    wrap.appendChild(pre);
  });

  // 2. Responsive table wrappers (full-width when narrow, scrollable when wide)
  document.querySelectorAll('.post-content table').forEach((table) => {
    if (table.closest('.table-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
  });

  // 3. Heading anchor links + collapsible TOC (for posts with 4+ headings)
  const postContent = document.querySelector('.post-content');
  if (postContent) {
    const headings = Array.from(postContent.querySelectorAll('h1, h2, h3'));
    const usedIds = new Set();

    headings.forEach((h) => {
      let id = h.id || h.textContent.trim().toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
      if (!id) id = 'section';
      let unique = id;
      let i = 2;
      while (usedIds.has(unique)) {
        unique = `${id}-${i++}`;
      }
      usedIds.add(unique);
      h.id = unique;

      const anchor = document.createElement('a');
      anchor.className = 'heading-anchor';
      anchor.href = `#${unique}`;
      anchor.textContent = '#';
      anchor.setAttribute('aria-label', `Link to ${h.textContent.trim()}`);
      h.appendChild(anchor);
    });

    const tocMount = document.getElementById('toc-mount');
    if (tocMount && headings.length >= 4) {
      const details = document.createElement('details');
      details.className = 'toc';

      const summary = document.createElement('summary');
      summary.textContent = `Table of Contents (${headings.length} sections)`;
      details.appendChild(summary);

      const list = document.createElement('ul');
      list.className = 'toc-list';

      headings.forEach((h) => {
        const li = document.createElement('li');
        if (h.tagName === 'H3') li.className = 'toc-h3';
        const link = document.createElement('a');
        link.href = `#${h.id}`;
        // Exclude the appended '#' anchor text
        link.textContent = h.childNodes[0] ? h.textContent.replace(/#$/, '').trim() : h.textContent;
        li.appendChild(link);
        list.appendChild(li);
      });

      details.appendChild(list);
      tocMount.appendChild(details);
    }

    // 4. Image captions (from alt text) & click-to-zoom lightbox
    const postImages = Array.from(postContent.querySelectorAll('img'));
    if (postImages.length > 0) {
      const lightbox = document.createElement('div');
      lightbox.className = 'lightbox';
      lightbox.hidden = true;
      lightbox.setAttribute('role', 'dialog');
      lightbox.setAttribute('aria-modal', 'true');
      lightbox.setAttribute('aria-label', 'Image preview');

      const closeBtn = document.createElement('button');
      closeBtn.className = 'lightbox-close';
      closeBtn.type = 'button';
      closeBtn.textContent = 'ESC / Close';

      const lbImg = document.createElement('img');
      lbImg.className = 'lightbox-img';
      lbImg.alt = '';

      const lbCap = document.createElement('p');
      lbCap.className = 'lightbox-caption';

      lightbox.appendChild(closeBtn);
      lightbox.appendChild(lbImg);
      lightbox.appendChild(lbCap);
      document.body.appendChild(lightbox);

      let lastFocused = null;
      const closeLightbox = () => {
        lightbox.hidden = true;
        document.body.style.overflow = '';
        if (lastFocused) lastFocused.focus();
      };

      closeBtn.addEventListener('click', closeLightbox);
      lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) closeLightbox();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !lightbox.hidden) closeLightbox();
      });

      postImages.forEach((img) => {
        const alt = (img.getAttribute('alt') || '').trim();
        if (alt && !img.closest('figure')) {
          const parent = img.parentElement;
          const figure = document.createElement('figure');
          figure.className = 'post-figure';
          const caption = document.createElement('figcaption');
          caption.textContent = alt;

          if (parent && parent.tagName === 'P' && parent.childNodes.length === 1) {
            parent.parentNode.insertBefore(figure, parent);
            figure.appendChild(img);
            figure.appendChild(caption);
            parent.remove();
          } else {
            img.parentNode.insertBefore(figure, img);
            figure.appendChild(img);
            figure.appendChild(caption);
          }
        }

        img.setAttribute('tabindex', '0');
        const openLightbox = () => {
          lastFocused = document.activeElement;
          lbImg.src = img.currentSrc || img.src;
          lbImg.alt = alt;
          lbCap.textContent = alt;
          lbCap.hidden = !alt;
          lightbox.hidden = false;
          document.body.style.overflow = 'hidden';
          closeBtn.focus();
        };
        img.addEventListener('click', openLightbox);
        img.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openLightbox();
          }
        });
      });
    }
  }

  // 5. Instant terminal grep filter on /posts/
  const filterInput = document.getElementById('post-filter');
  const postsList = document.getElementById('posts-list');
  if (filterInput && postsList) {
    const items = Array.from(postsList.querySelectorAll('li'));
    const countEl = document.getElementById('post-count');
    const emptyEl = document.getElementById('posts-empty');
    const total = items.length;

    const applyFilter = () => {
      const q = filterInput.value.trim().toLowerCase();
      let visible = 0;
      items.forEach((li) => {
        const hay = li.getAttribute('data-search') || '';
        const match = !q || hay.includes(q);
        li.style.display = match ? '' : 'none';
        if (match) visible++;
      });
      if (countEl) {
        countEl.textContent = q ? `${visible} of ${total} matching` : `total ${total}`;
      }
      if (emptyEl) {
        emptyEl.hidden = visible > 0;
      }
    };

    filterInput.addEventListener('input', applyFilter);

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== filterInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          filterInput.focus();
        }
      } else if (e.key === 'Escape' && document.activeElement === filterInput) {
        filterInput.value = '';
        applyFilter();
        filterInput.blur();
      }
    });
  }
})();
