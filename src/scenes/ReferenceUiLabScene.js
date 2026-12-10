import Phaser from 'phaser';
import { CROSSWORD_CANVAS } from '../game/crosswordShellLayout.js';
import { addText } from './crosswordShellHelpers.js';

const CARD_WIDTH = 184;
const CARD_HEIGHT = 190;
const CARD_GAP = 12;
const GRID_LEFT = 17;
const GRID_TOP = 188;
const FOOTER_HEIGHT = 42;

/**
 * Development-only visual catalogue for the UI sprites extracted from the
 * supplied reference APK. It is deliberately not part of the production
 * runtime allowlist: the sprites remain reference-only-unverified.
 */
export class ReferenceUiLabScene extends Phaser.Scene {
    constructor() {
        super({ key: 'ReferenceUiLabScene' });
        this.assetGroups = [];
        this.activeGroup = 'all';
        this.scrollY = 0;
        this.contentHeight = 0;
        this.failedKeys = new Set();
        this.disposed = false;
    }

    create() {
        this.disposed = false;
        this.cameras.main.setBackgroundColor(0xedf2f7);
        this.gallery = this.add.container(0, GRID_TOP);
        this.categoryLayer = this.add.container(0, 0).setDepth(20);
        this.chromeLayer = this.add.container(0, 0).setDepth(30);
        this.drawChrome();
        this.loadingText = addText(this, 305, 520, 'Загружаем UI-элементы…', {
            fontSize: '21px', color: '#4a6584',
        });
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.disposed = true;
            this.input.off('wheel', this.onWheel, this);
            this.input.off('pointerdown', this.handlePointerDown, this);
            this.input.off('pointermove', this.onPointerMove, this);
            this.input.off('pointerup', this.onPointerUp, this);
            this.input.keyboard?.off('keydown', this.onKeyDown, this);
        });
        void this.bootCatalogue();
    }

    async bootCatalogue() {
        try {
            const module = await import('../data/reference-ui-lab.js');
            if (this.disposed) return;
            this.assetGroups = module.REFERENCE_UI_LAB_GROUPS;
            const assets = module.REFERENCE_UI_LAB_ASSETS;
            const base = import.meta.env.BASE_URL || '/';
            let pending = 0;
            for (const asset of assets) {
                if (this.textures.exists(asset.key)) continue;
                this.load.image(asset.key, `${base}${asset.path}`);
                pending += 1;
            }
            this.load.on('loaderror', this.onLoadError, this);
            this.load.once('complete', this.onLoadComplete, this);
            if (pending === 0) this.onLoadComplete();
            else this.load.start();
        } catch (error) {
            console.error('[ReferenceUiLab] Unable to load catalogue:', error);
            this.loadingText?.setText('Не удалось загрузить каталог UI');
        }
    }

    onLoadError(file) {
        if (file?.key) this.failedKeys.add(file.key);
    }

    onLoadComplete() {
        if (this.disposed) return;
        this.load.off('loaderror', this.onLoadError, this);
        this.loadingText?.destroy();
        this.createMask();
        this.renderCategories();
        this.renderCards();
        this.input.on('wheel', this.onWheel, this);
        this.input.on('pointerdown', this.handlePointerDown, this);
        this.input.on('pointermove', this.onPointerMove, this);
        this.input.on('pointerup', this.onPointerUp, this);
        this.input.keyboard?.on('keydown', this.onKeyDown, this);
    }

    drawChrome() {
        const h = this.scale.gameSize.height || CROSSWORD_CANVAS.height;
        const header = this.add.graphics();
        header.fillStyle(0xffffff, 1);
        header.fillRect(0, 0, 610, 88);
        header.lineStyle(1, 0xd7e0ea, 1);
        header.lineBetween(0, 88, 610, 88);
        this.chromeLayer.add(header);
        this.chromeLayer.add(addText(this, 18, 29, 'Референсные UI-элементы', {
            fontSize: '23px', fontStyle: 'bold', color: '#243b5a',
        }, 0, 0.5));
        this.chromeLayer.add(addText(this, 18, 62, 'DEV-витрина · только проверка · реклама исключена', {
            fontSize: '12px', color: '#60758d',
        }, 0, 0.5));
        this.drawButton(this.chromeLayer, 526, 43, 148, 38, 'В игру', () => {
            this.scene.start('CrosswordHomeScene');
        }, { fill: 0xe7f1ff, color: '#245fae' });
        const footer = this.add.graphics();
        footer.fillStyle(0xffffff, 0.98);
        footer.fillRect(0, h - FOOTER_HEIGHT, 610, FOOTER_HEIGHT);
        footer.lineStyle(1, 0xd7e0ea, 1);
        footer.lineBetween(0, h - FOOTER_HEIGHT, 610, h - FOOTER_HEIGHT);
        this.chromeLayer.add(footer);
        this.footerText = addText(this, 18, h - FOOTER_HEIGHT / 2, '', {
            fontSize: '11px', color: '#60758d',
        }, 0, 0.5);
        this.chromeLayer.add(this.footerText);
        this.scrollTrack = this.add.graphics().setDepth(31);
        this.scrollThumb = this.add.graphics().setDepth(32);
    }

    drawButton(layer, x, y, width, height, label, onPress, { fill = 0xffffff, color = '#354e68', stroke = 0xd5dfeb } = {}) {
        const graphics = this.add.graphics();
        graphics.fillStyle(fill, 1);
        graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 8);
        graphics.lineStyle(1, stroke, 1);
        graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 8);
        layer.add(graphics);
        layer.add(addText(this, x, y, label, {
            fontSize: '12px', fontStyle: 'bold', color,
        }));
        const zone = this.add.zone(x, y, width, height).setInteractive({ useHandCursor: true });
        zone.on('pointerup', onPress);
        layer.add(zone);
        return zone;
    }

    createMask() {
        const h = this.scale.gameSize.height || CROSSWORD_CANVAS.height;
        const shape = this.make.graphics({ add: false });
        shape.fillStyle(0xffffff, 1);
        shape.fillRect(0, GRID_TOP, 610, h - GRID_TOP - FOOTER_HEIGHT);
        this.gallery.setMask(shape.createGeometryMask());
    }

    renderCategories() {
        this.categoryLayer.removeAll(true);
        const categories = [{ id: 'all', title: 'Все' }, ...this.assetGroups];
        categories.forEach((category, index) => {
            const firstRowCount = 5;
            const row = index < firstRowCount ? 0 : 1;
            const rowItems = row === 0 ? categories.slice(0, firstRowCount) : categories.slice(firstRowCount);
            const column = row === 0 ? index : index - firstRowCount;
            const gap = 6;
            const width = (578 - gap * (rowItems.length - 1)) / rowItems.length;
            const x = 16 + width / 2 + column * (width + gap);
            const y = 110 + row * 36;
            const selected = category.id === this.activeGroup;
            this.drawButton(this.categoryLayer, x, y, width, 30, category.title, () => {
                this.activeGroup = category.id;
                this.scrollY = 0;
                this.renderCategories();
                this.renderCards();
            }, selected
                ? { fill: 0x356fae, color: '#ffffff', stroke: 0x356fae }
                : { fill: 0xffffff, color: '#435a73' });
        });
    }

    visibleAssets() {
        if (this.activeGroup === 'all') return this.assetGroups.flatMap((group) => group.files.map((name) => ({ name, group: group.id })));
        const group = this.assetGroups.find(({ id }) => id === this.activeGroup);
        return group ? group.files.map((name) => ({ name, group: group.id })) : [];
    }

    renderCards() {
        this.gallery.removeAll(true);
        const assets = this.visibleAssets();
        const rows = Math.ceil(assets.length / 3);
        this.contentHeight = rows * CARD_HEIGHT + Math.max(0, rows - 1) * CARD_GAP + 20;
        assets.forEach((asset, index) => {
            const column = index % 3;
            const row = Math.floor(index / 3);
            const x = GRID_LEFT + CARD_WIDTH / 2 + column * (CARD_WIDTH + CARD_GAP);
            const y = CARD_HEIGHT / 2 + row * (CARD_HEIGHT + CARD_GAP);
            this.drawCard(x, y, asset.name);
        });
        const groupTitle = this.activeGroup === 'all'
            ? 'Все элементы'
            : this.assetGroups.find(({ id }) => id === this.activeGroup)?.title ?? '';
        const failureText = this.failedKeys.size ? ` · ошибок: ${this.failedKeys.size}` : '';
        this.footerText?.setText(`${groupTitle}: ${assets.length}${failureText} · колесо/стрелки — прокрутка`);
        this.setScroll(this.scrollY);
    }

    drawCard(x, y, name) {
        const card = this.add.graphics();
        card.fillStyle(0xffffff, 1);
        card.fillRoundedRect(x - CARD_WIDTH / 2, y - CARD_HEIGHT / 2, CARD_WIDTH, CARD_HEIGHT, 10);
        card.lineStyle(1, 0xd7e0ea, 1);
        card.strokeRoundedRect(x - CARD_WIDTH / 2, y - CARD_HEIGHT / 2, CARD_WIDTH, CARD_HEIGHT, 10);
        this.gallery.add(card);

        const previewX = x - 72;
        const previewY = y - CARD_HEIGHT / 2 + 14;
        const previewW = 144;
        const previewH = 98;
        const checker = this.add.graphics();
        const cell = 8;
        for (let row = 0; row < Math.ceil(previewH / cell); row += 1) {
            for (let column = 0; column < Math.ceil(previewW / cell); column += 1) {
                checker.fillStyle((row + column) % 2 ? 0xf2f4f7 : 0xe2e7ed, 1);
                checker.fillRect(previewX + column * cell, previewY + row * cell, cell, cell);
            }
        }
        this.gallery.add(checker);

        const key = `reference-lab:${name}`;
        if (this.textures.exists(key)) {
            const image = this.add.image(x, previewY + previewH / 2, key);
            const scale = Math.min(136 / image.width, 90 / image.height, 4);
            image.setDisplaySize(Math.max(1, image.width * scale), Math.max(1, image.height * scale));
            this.gallery.add(image);
        } else {
            this.gallery.add(addText(this, x, previewY + previewH / 2, 'Не загружен', {
                fontSize: '12px', color: '#b23b3b',
            }));
        }

        this.gallery.add(addText(this, x, y + 45, name, {
            fontSize: '11px', fontStyle: 'bold', color: '#334d67',
            align: 'center', wordWrap: { width: CARD_WIDTH - 14 }, maxLines: 2,
        }));
        const source = this.textures.get(key)?.getSourceImage?.();
        const dimensions = source?.width ? `${source.width} × ${source.height}px` : 'ошибка загрузки';
        this.gallery.add(addText(this, x, y + 76, dimensions, {
            fontSize: '10px', color: '#75869a',
        }));
    }

    maxScroll() {
        const h = this.scale.gameSize.height || CROSSWORD_CANVAS.height;
        return Math.max(0, this.contentHeight - (h - GRID_TOP - FOOTER_HEIGHT));
    }

    setScroll(value) {
        this.scrollY = Phaser.Math.Clamp(Number(value) || 0, 0, this.maxScroll());
        this.gallery.y = GRID_TOP - this.scrollY;
        const h = this.scale.gameSize.height || CROSSWORD_CANVAS.height;
        const trackTop = GRID_TOP + 4;
        const trackHeight = h - GRID_TOP - FOOTER_HEIGHT - 8;
        this.scrollTrack.clear();
        this.scrollThumb.clear();
        if (this.maxScroll() <= 0) return;
        this.scrollTrack.fillStyle(0xd9e1ea, 1);
        this.scrollTrack.fillRoundedRect(602, trackTop, 4, trackHeight, 2);
        const thumbHeight = Math.max(34, trackHeight * (trackHeight / this.contentHeight));
        const travel = Math.max(1, trackHeight - thumbHeight);
        const thumbY = trackTop + travel * (this.scrollY / this.maxScroll());
        this.scrollThumb.fillStyle(0x7890a8, 1);
        this.scrollThumb.fillRoundedRect(602, thumbY, 4, thumbHeight, 2);
    }

    onWheel(_pointer, _objects, _deltaX, deltaY) {
        if (!this.scene.isActive()) return;
        this.setScroll(this.scrollY + deltaY * 0.85);
    }

    onPointerMove(pointer) {
        if (!this.dragPointer || !pointer.isDown) return;
        const delta = pointer.y - this.dragStartY;
        if (Math.abs(delta) > 4) this.dragMoved = true;
        if (this.dragMoved) this.setScroll(this.dragStartScroll - delta);
    }

    onPointerUp(pointer) {
        if (this.dragPointer !== pointer.id) return;
        this.dragPointer = null;
        this.dragMoved = false;
    }

    onKeyDown(event) {
        const page = 520;
        if (event.code === 'ArrowDown') this.setScroll(this.scrollY + 90);
        else if (event.code === 'ArrowUp') this.setScroll(this.scrollY - 90);
        else if (event.code === 'PageDown' || event.code === 'Space') this.setScroll(this.scrollY + page);
        else if (event.code === 'PageUp') this.setScroll(this.scrollY - page);
        else if (event.code === 'Home') this.setScroll(0);
        else if (event.code === 'End') this.setScroll(this.maxScroll());
        else return;
        event.preventDefault?.();
    }

    // Category controls and the fixed header stay interactive while the
    // gallery itself can be dragged anywhere below the category strip.
    handlePointerDown(pointer) {
        if (pointer.y < GRID_TOP) return;
        this.dragPointer = pointer.id;
        this.dragStartY = pointer.y;
        this.dragStartScroll = this.scrollY;
        this.dragMoved = false;
    }
}
