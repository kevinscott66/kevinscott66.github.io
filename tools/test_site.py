"""Regression checks for publication mistakes, using temporary copies only."""
import base64
import hashlib
import re
import shutil
import tempfile
import unittest
from pathlib import Path
from check_site import check_site
from site_common import ROOT, page_paths
from sync_assets import sync


class DemoScriptPolicies(unittest.TestCase):
    def test_vahtahoz_cache_keys(self):
        from version_vahtahoz import DEMO, DEPENDENCIES, versioned
        for name in DEPENDENCIES:
            with self.subTest(asset=name):
                self.assertEqual((DEMO / name).read_text(), versioned(name),
                                 'Run python3 tools/version_vahtahoz.py')

    def test_vahtahoz_sandbox_and_rendering(self):
        demo = ROOT / 'demos/vahtahoz'
        self.assertIn('sandbox="allow-scripts allow-downloads"', (demo / 'index.html').read_text())
        page = (demo / 'workspace.html').read_text()
        for rule in ("script-src 'self';", "script-src-attr 'none';", "connect-src 'none';"):
            self.assertIn(rule, page)
        app = (demo / 'app.js').read_text()
        self.assertNotRegex(app, r'\.innerHTML\s*=(?!=)(?!\s*cleanView\()')
        self.assertNotRegex(app, r'\b(?:fetch|eval)\s*\(|supabase\.co')
        self.assertIn('DOMPurify.sanitize', app)
        self.assertIn('parseBackup(r.result)', app)

    def test_only_local_or_hash_approved_scripts(self):
        for page in [*(ROOT / 'demos').glob('*/index.html'), ROOT / 'demos/dom/help.html']:
            with self.subTest(page=page):
                html = page.read_text()
                policy = re.search(r'content="(default-src [^"]+)"', html)
                self.assertIsNotNone(policy)
                rules = [item.strip().split() for item in policy[1].split(';')]
                scripts = next(rule[1:] for rule in rules if rule and rule[0] == 'script-src')
                self.assertIn("'self'", scripts)
                for source in scripts:
                    self.assertRegex(source, r"^'(self|sha256-[a-zA-Z0-9+/]+=*)'$")
                for code in re.findall(r'<script>(.*?)</script>', html, re.S):
                    digest = base64.b64encode(hashlib.sha256(code.encode()).digest()).decode()
                    self.assertIn(f"'sha256-{digest}'", scripts)

    def test_demo_views_have_no_inline_handlers(self):
        for folder in ('vahtahoz', 'lila', 'forma', 'dom', 'ritm', 'nemigo'):
            for path in (ROOT / 'demos' / folder).iterdir():
                if path.suffix in ('.js', '.html'):
                    with self.subTest(path=path):
                        self.assertNotRegex(path.read_text(), r'(?i)\son[a-z]+\s*=\s*["\x27]')


    def test_dom_preview_is_text_only(self):
        folder = ROOT / 'demos/dom'
        page = (folder / 'help.html').read_text()
        for rule in ("connect-src 'none'", "form-action 'none'", "script-src-attr 'none'",
                     "require-trusted-types-for 'script'", "trusted-types 'none'"):
            self.assertIn(rule, page)
        script = (folder / 'app.js').read_text()
        self.assertNotRegex(script, r'innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(')


class PublicationChecks(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        shutil.copytree(ROOT / 'assets', self.root / 'assets')
        shutil.copytree(ROOT / 'demos', self.root / 'demos')
        shutil.copytree(ROOT / 'invitik/newyear', self.root / 'invitik/newyear')
        shutil.copyfile(ROOT / 'sitemap.xml', self.root / 'sitemap.xml')
        for path in page_paths():
            target = self.root / path.relative_to(ROOT)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)

    def replace(self, relative, old, new):
        path = self.root / relative
        content = path.read_text()
        self.assertIn(old, content)
        path.write_text(content.replace(old, new, 1))

    def test_css_update_requires_sync_and_sync_is_idempotent(self):
        path = self.root / 'assets/site.css'
        path.write_text(path.read_text() + '\n/* changed */\n')
        with self.assertRaisesRegex(ValueError, 'stale stylesheet'):
            check_site(self.root)
        self.assertEqual(sync(self.root), 6)
        self.assertEqual(check_site(self.root), 8)
        self.assertEqual(sync(self.root), 0)

    def test_sync_does_not_partially_write_invalid_site(self):
        self.replace('ru/case-studies/agent/index.html', '/assets/site.css', '/assets/missing.css')
        css = self.root / 'assets/site.css'
        css.write_text(css.read_text() + '\n/* changed */\n')
        before = (self.root / 'index.html').read_text()
        with self.assertRaises(ValueError):
            sync(self.root)
        self.assertEqual((self.root / 'index.html').read_text(), before)

    def test_missing_responsive_image_variant_fails(self):
        import re
        content = (self.root / 'index.html').read_text()
        image = re.search(r'srcSet="([^"]+)"', content) or re.search(r'srcset="([^"]+)"', content)
        self.assertIsNotNone(image)
        smallest = image[1].split(',')[0].split()[0]
        (self.root / smallest.lstrip('/')).unlink()
        with self.assertRaisesRegex(ValueError, 'missing asset'):
            check_site(self.root)

    def test_missing_client_bundle_fails(self):
        import json
        manifest = json.loads((self.root / 'assets/coreverse/.vite/manifest.json').read_text())
        (self.root / 'assets/coreverse' / manifest['index.html']['file']).unlink()
        with self.assertRaisesRegex(ValueError, 'missing asset'):
            check_site(self.root)

    def test_rejects_russian_prose_on_english_page(self):
        self.replace('case-studies/airchat/index.html', '</h1>', ' Русский текст</h1>')
        with self.assertRaisesRegex(ValueError, 'Russian prose on English page'):
            check_site(self.root)

    def test_rejects_cross_language_case_navigation(self):
        self.replace('ru/case-studies/agent/index.html',
                     'href="/ru/case-studies/airchat/"', 'href="/case-studies/airchat/"')
        with self.assertRaisesRegex(ValueError, 'cross-language content link'):
            check_site(self.root)

    def test_rejects_wrong_resume_language(self):
        self.replace('index.html', '/assets/resume-alexander-pavlovich-en.pdf',
                     '/assets/resume-alexander-pavlovich-ru.pdf')
        with self.assertRaisesRegex(ValueError, 'wrong resume language'):
            check_site(self.root)

    def test_homepage_has_content_without_javascript(self):
        from check_site import Page
        for relative in ('index.html', 'ru/index.html'):
            p = Page(relative)
            p.feed((self.root / relative).read_text())
            self.assertTrue({'agent','airchat','kom17','vahtahoz','viora','sloyra','vedomost','delabs','demos','services','collaboration'} <= set(p.ids))

    def test_first_view_devices_do_not_wait_for_javascript(self):
        import re
        for relative in ('index.html', 'ru/index.html'):
            html = (self.root / relative).read_text()
            hero = html.split('class="hero-objects"', 1)[1].split('class="hero-copy"', 1)[0]
            self.assertEqual(len(re.findall(r'<img[^>]*loading="eager"', hero)), 2)
            self.assertIn('fetchPriority="high"', hero)
            self.assertIn('macbook-agent-', hero)
            self.assertIn('iphone-airchat-', hero)
            self.assertNotIn('scene-loading', html)

    def test_home_javascript_stays_within_device_experience_budget(self):
        import json
        manifest = json.loads((self.root / 'assets/coreverse/.vite/manifest.json').read_text())
        scripts = [entry['file'] for entry in manifest.values() if entry['file'].endswith('.js')]
        self.assertLess(sum((self.root / 'assets/coreverse' / file).stat().st_size for file in scripts), 300_000)

    def test_wrong_translation_target(self):
        self.replace('index.html', 'hreflang="ru" href="https://dobropalm.tech/ru/"',
                     'hreflang="ru" href="https://dobropalm.tech/"')
        with self.assertRaisesRegex(ValueError, 'translation links'):
            check_site(self.root)

    def test_wrong_sitemap_with_same_page_count(self):
        self.replace('sitemap.xml', '<loc>https://dobropalm.tech/</loc>', '<loc>https://dobropalm.tech/missing/</loc>')
        with self.assertRaisesRegex(ValueError, 'Sitemap routes'):
            check_site(self.root)

    def test_portrait_without_full_frame_style(self):
        self.replace('index.html', 'class="portrait"', 'class="landscape"')
        with self.assertRaisesRegex(ValueError, 'portrait without'):
            check_site(self.root)

    def test_caption_cannot_be_borrowed_from_another_video(self):
        self.replace('index.html', 'kind="captions"', 'kind="metadata"')
        with self.assertRaisesRegex(ValueError, 'missing en captions'):
            check_site(self.root)


if __name__ == '__main__':
    unittest.main()
