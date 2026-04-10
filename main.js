import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Game Constants
const GRID_SIZE = 3;
const CELL_SIZE = 1;
const SPACING = 0.2;

class TicTacToe3D {
    constructor() {
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setClearColor(0xAAB68F, 1); // 將 #E2F2BF 調暗 25% $\rightarrow$ #AAB68F
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        document.getElementById('canvas-container').appendChild(this.renderer.domElement);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.camera.position.set(5, 5, 5);
        this.controls.update();

        // Initialize state first
        this.currentPlayer = 'X';
        this.gameActive = true;
        this.gameMode = 'pvp'; // 'pvp' or 'pve'
        this.hasCenterCell = true;
        this.winningLine = null;
        this.potentialWinCells = new Set();
        this.pieces = [];
        this.boardState = Array(GRID_SIZE).fill(null).map(() => 
            Array(GRID_SIZE).fill(null).map(() => 
                Array(GRID_SIZE).fill(null)
            )
        );
        this.winLines = this.generateWinLines();

        this.initLights();
        this.initBoard();
        this.initInteractions();
        this.initUI();
        this.updatePotentialHints();
        this.animate();
    }

    initLights() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);

        const pointLight = new THREE.PointLight(0xffffff, 1);
        pointLight.position.set(10, 10, 10);
        this.scene.add(pointLight);
    }

    initBoard() {
        this.cells = [];
        const geometry = new THREE.BoxGeometry(CELL_SIZE, CELL_SIZE, CELL_SIZE);
        const yColors = [0x605CF2, 0x524ECE, 0x4340A9]; 
        
        for (let x = 0; x < GRID_SIZE; x++) {
            for (let y = 0; y < GRID_SIZE; y++) {
                for (let z = 0; z < GRID_SIZE; z++) {
                    const material = new THREE.MeshPhongMaterial({
                        color: yColors[y],
                        transparent: true,
                        opacity: 0.2,
                        wireframe: false
                    });
                    const cell = new THREE.Mesh(geometry, material);
                    
                    cell.position.set(
                        (x - (GRID_SIZE - 1) / 2) * (CELL_SIZE + SPACING),
                        (y - (GRID_SIZE - 1) / 2) * (CELL_SIZE + SPACING),
                        (z - (GRID_SIZE - 1) / 2) * (CELL_SIZE + SPACING)
                    );
                    
                    cell.userData = { x, y, z, originalOpacity: 0.2 };
                    
                    // 中心格處理
                    if (x === 1 && y === 1 && z === 1) {
                        cell.userData.isCenter = true;
                        cell.visible = this.hasCenterCell;
                    } else {
                        cell.userData.isCenter = false;
                    }

                    // 添加純紅色邊框線
                    const edges = new THREE.EdgesGeometry(geometry);
                    const lineMaterial = new THREE.LineBasicMaterial({ color: 0xff0000, linewidth: 2 });
                    const line = new THREE.LineSegments(edges, lineMaterial);
                    line.position.copy(cell.position);
                    line.userData = { isBorder: true, parentCell: cell };
                    
                    this.scene.add(cell);
                    this.scene.add(line);
                    this.cells.push(cell);
                }
            }
        }

        const axesHelper = new THREE.AxesHelper(5);
        this.scene.add(axesHelper);
    }

    initInteractions() {
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.hoveredCell = null;

        window.addEventListener('mousemove', (e) => {
            this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

            this.raycaster.setFromCamera(this.mouse, this.camera);
            const intersects = this.raycaster.intersectObjects(this.cells);

            if (intersects.length > 0) {
                const cell = intersects[0].object;
                // 如果中心格被禁用且點擊到中心格，則跳過
                if (cell.userData.isCenter && !this.hasCenterCell) return;

                if (this.hoveredCell !== cell) {
                    if (this.hoveredCell) this.hoveredCell.material.opacity = this.hoveredCell.userData.originalOpacity;
                    this.hoveredCell = cell;
                    this.hoveredCell.material.opacity = 0.6;
                }
            } else if (this.hoveredCell) {
                this.hoveredCell.material.opacity = this.hoveredCell.userData.originalOpacity;
                this.hoveredCell = null;
            }
        });

        window.addEventListener('click', (e) => {
            if (!this.gameActive) return;

            this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
            this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

            this.raycaster.setFromCamera(this.mouse, this.camera);
            const intersects = this.raycaster.intersectObjects(this.cells);

            if (intersects.length > 0) {
                const clickedCell = intersects[0].object;
                // 如果中心格被禁用且點擊到中心格，則跳過
                if (clickedCell.userData.isCenter && !this.hasCenterCell) return;

                const { x, y, z } = clickedCell.userData;
                this.handleMove(x, y, z);
            }
        });

        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }

    initUI() {
        this.statusEl = document.getElementById('status');
        this.modeEl = document.getElementById('gameMode');
        this.resetBtn = document.getElementById('resetBtn');
        this.centerToggle = document.getElementById('centerCellToggle');

        this.modeEl.addEventListener('change', (e) => {
            this.gameMode = e.target.value;
            this.resetGame();
        });

        this.centerToggle.addEventListener('change', (e) => {
            this.hasCenterCell = e.target.checked;
            this.updateCenterCellVisibility();
            this.resetGame();
        });

        this.resetBtn.addEventListener('click', () => this.resetGame());
    }

    updateCenterCellVisibility() {
        const centerCell = this.cells.find(c => c.userData.isCenter);
        if (centerCell) {
            centerCell.visible = this.hasCenterCell;
            // 同步隱藏對應的邊框線
            this.scene.children.forEach(child => {
                if (child.userData.isBorder && child.userData.parentCell === centerCell) {
                    child.visible = this.hasCenterCell;
                }
            });
        }
    }

    generateWinLines() {
        const lines = [];

        // 1. Orthogonal Lines (Straight)
        for (let i = 0; i < GRID_SIZE; i++) {
            for (let j = 0; j < GRID_SIZE; j++) {
                // X-axis lines
                lines.push([[0, i, j], [1, i, j], [2, i, j]]);
                // Y-axis lines
                lines.push([[i, 0, j], [i, 1, j], [i, 2, j]]);
                // Z-axis lines
                lines.push([[i, j, 0], [i, j, 1], [i, j, 2]]);
            }
        }

        // 2. 2D Face Diagonals
        for (let i = 0; i < GRID_SIZE; i++) {
            // XY planes
            lines.push([[0, 0, i], [1, 1, i], [2, 2, i]]);
            lines.push([[0, 2, i], [1, 1, i], [2, 0, i]]);
            // XZ planes
            lines.push([[0, i, 0], [1, i, 1], [2, i, 2]]);
            lines.push([[0, i, 2], [1, i, 1], [2, i, 0]]);
            // YZ planes
            lines.push([[i, 0, 0], [i, 1, 1], [i, 2, 2]]);
            lines.push([[i, 0, 2], [i, 1, 1], [i, 2, 0]]);
        }

        // 3. 3D Space Diagonals
        lines.push([[0, 0, 0], [1, 1, 1], [2, 2, 2]]);
        lines.push([[0, 0, 2], [1, 1, 1], [2, 2, 0]]);
        lines.push([[0, 2, 0], [1, 1, 1], [2, 0, 2]]);
        lines.push([[2, 0, 0], [1, 1, 1], [0, 2, 2]]);

        return lines;
    }

    handleMove(x, y, z) {
        if (this.boardState[x][y][z]) return;
        if (x === 1 && y === 1 && z === 1 && !this.hasCenterCell) return;

        this.boardState[x][y][z] = this.currentPlayer;
        this.placePiece(x, y, z, this.currentPlayer);

        const winLine = this.checkWin();
        if (winLine) {
            this.winningLine = winLine;
            this.statusEl.innerText = `玩家 ${this.currentPlayer} 獲勝！`;
            this.gameActive = false;
            return;
        }

        if (this.isBoardFull()) {
            this.statusEl.innerText = `平局！`;
            this.gameActive = false;
            return;
        }

        this.currentPlayer = this.currentPlayer === 'X' ? 'O' : 'X';
        this.statusEl.innerText = `輪到 ${this.currentPlayer} 行棋`;
        this.updatePotentialHints();

        if (this.gameActive && this.gameMode === 'pve' && this.currentPlayer === 'O') {
            setTimeout(() => this.aiMove(), 500);
        }
    }

    placePiece(x, y, z, player) {
        const geometry = player === 'X' 
            ? new THREE.BoxGeometry(0.6, 0.6, 0.6) 
            : new THREE.SphereGeometry(0.4, 32, 32);
        
        const material = new THREE.MeshPhongMaterial({ 
            color: player === 'X' ? 0xff0000 : 0x0000ff,
            emissive: 0x000000
        });
        
        const piece = new THREE.Mesh(geometry, material);
        
        piece.position.set(
            (x - (GRID_SIZE - 1) / 2) * (CELL_SIZE + SPACING),
            (y - (GRID_SIZE - 1) / 2) * (CELL_SIZE + SPACING),
            (z - (GRID_SIZE - 1) / 2) * (CELL_SIZE + SPACING)
        );
        
        piece.userData = { x, y, z };
        this.scene.add(piece);
        this.pieces.push(piece);
    }

    aiMove() {
        const opponent = 'X';
        const me = 'O';

        // 1. 檢查自己是否能一步獲勝
        for (const line of this.winLines) {
            if (!this.hasCenterCell && line.some(([x, y, z]) => x === 1 && y === 1 && z === 1)) continue;
            
            const emptyPos = line.filter(([x, y, z]) => !this.boardState[x][y][z]);
            if (emptyPos.length === 1) {
                const [x, y, z] = emptyPos[0];
                const otherTwo = line.filter(([x, y, z]) => this.boardState[x][y][z] === me);
                if (otherTwo.length === 2) {
                    this.handleMove(x, y, z);
                    return;
                }
            }
        }

        // 2. 檢查對手是否能一步獲勝 -> 必須封堵
        for (const line of this.winLines) {
            if (!this.hasCenterCell && line.some(([x, y, z]) => x === 1 && y === 1 && z === 1)) continue;

            const emptyPos = line.filter(([x, y, z]) => !this.boardState[x][y][z]);
            if (emptyPos.length === 1) {
                const [x, y, z] = emptyPos[0];
                const otherTwo = line.filter(([x, y, z]) => this.boardState[x][y][z] === opponent);
                if (otherTwo.length === 2) {
                    this.handleMove(x, y, z);
                    return;
                }
            }
        }

        // 3. 優先佔領中心點 (如果啟用)
        if (this.hasCenterCell && !this.boardState[1][1][1]) {
            this.handleMove(1, 1, 1);
            return;
        }

        // 4. 隨機落子
        const emptyCells = [];
        for (let x = 0; x < GRID_SIZE; x++) {
            for (let y = 0; y < GRID_SIZE; y++) {
                for (let z = 0; z < GRID_SIZE; z++) {
                    if (x === 1 && y === 1 && z === 1 && !this.hasCenterCell) continue;
                    if (!this.boardState[x][y][z]) {
                        emptyCells.push({ x, y, z });
                    }
                }
            }
        }

        if (emptyCells.length > 0) {
            const randomCell = emptyCells[Math.floor(Math.random() * emptyCells.length)];
            this.handleMove(randomCell.x, randomCell.y, randomCell.z);
        }
    }

    checkWin() {
        for (const line of this.winLines) {
            if (!this.hasCenterCell) {
                if (line.some(([x, y, z]) => x === 1 && y === 1 && z === 1)) continue;
            }

            const [[x1, y1, z1], [x2, y2, z2], [x3, y3, z3]] = line;
            if (this.boardState[x1][y1][z1] && 
                this.boardState[x1][y1][z1] === this.boardState[x2][y2][z2] &&
                this.boardState[x1][y1][z1] === this.boardState[x3][y3][z3]) {
                return line;
            }
        }
        return null;
    }

    isBoardFull() {
        return this.boardState.every(plane => 
            plane.every(row => 
                row.every(cell => cell !== null)
            )
        );
    }

    updatePotentialHints() {
        this.potentialWinCells.clear();
        if (!this.gameActive) return;

        // 為了更好的 UX，我們同時檢查目前玩家與對手的潛在獲勝格
        ['X', 'O'].forEach(player => {
            for (const line of this.winLines) {
                if (!this.hasCenterCell && line.some(([x, y, z]) => x === 1 && y === 1 && z === 1)) continue;

                const cellsInLine = line.map(([x, y, z]) => this.boardState[x][y][z]);
                const playerCount = cellsInLine.filter(p => p === player).length;
                const emptyCount = cellsInLine.filter(p => p === null).length;

                if (playerCount === 2 && emptyCount === 1) {
                    const emptyPos = line.find(([x, y, z]) => this.boardState[x][y][z] === null);
                    if (emptyPos) {
                        this.potentialWinCells.add(`${emptyPos[0]},${emptyPos[1]},${emptyPos[2]}`);
                    }
                }
            }
        });
    }

    resetGame() {
        // Clear pieces
        const pieces = this.scene.children.filter(child => 
            child instanceof THREE.Mesh && !this.cells.includes(child)
        );
        pieces.forEach(p => this.scene.remove(p));
        this.pieces = [];
        this.winningLine = null;
        this.potentialWinCells.clear();

        // Reset state
        this.boardState = Array(GRID_SIZE).fill(null).map(() => 
            Array(GRID_SIZE).fill(null).map(() => 
                Array(GRID_SIZE).fill(null)
            )
        );
        this.currentPlayer = 'X';
        this.gameActive = true;
        this.statusEl.innerText = `輪到 X 行棋`;
        this.updatePotentialHints();
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        
        const time = Date.now() * 0.005;
        const pulse = (Math.sin(time) + 1) / 2; // 0 to 1

        // 1. 處理連線獲勝動畫 (發光)
        if (this.winningLine) {
            const winColor = 0xffd700; // 改為金黃色 (Gold)
            this.pieces.forEach(piece => {
                const { x, y, z } = piece.userData;
                const isInWinLine = this.winningLine.some(([lx, ly, lz]) => lx === x && ly === y && lz === z);
                if (isInWinLine) {
                    piece.material.emissive.setRGB(
                        (winColor >> 16 & 255) / 255 * pulse,
                        (winColor >> 8 & 255) / 255 * pulse,
                        (winColor & 255) / 255 * pulse
                    );
                }
            });
        }

        // 2. 處理潛在連線提示 (方格顏色變化)
        this.cells.forEach(cell => {
            const { x, y, z } = cell.userData;
            const isPotential = this.potentialWinCells.has(`${x},${y},${z}`);
            
            if (isPotential && this.gameActive) {
                // 使用黃色脈衝效果
                cell.material.color.setRGB(
                    0.5 + 0.5 * pulse, 
                    0.5 + 0.5 * pulse, 
                    0 // 亮黃色脈衝
                );
                cell.material.opacity = 0.3 + 0.2 * pulse;
            } else if (cell !== this.hoveredCell) {
                // 還原顏色 (根據 Y 軸)
                const yColors = [0x00cc00, 0x00ff00, 0xccffcc];
                cell.material.color.setHex(yColors[y]);
                cell.material.opacity = cell.userData.originalOpacity;
            }
        });

        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }
}

new TicTacToe3D();
