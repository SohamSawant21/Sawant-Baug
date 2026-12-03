import * as THREE from 'three';

export type ToolMode = 'nail' | 'hook';
export type CashewColorType = 'yellow' | 'red';
export type BucketTier = 'paint' | 'woven' | 'jumbo';
export type BucketPlacementState = 'carried' | 'placed';

export type UpgradeId =
  | 'bamboo_nail'
  | 'long_nail'
  | 'woven_topli'
  | 'konkan_chappals'
  | 'spring_flick'
  | 'branch_hook'
  | 'drying_mat'
  | 'multi_prong'
  | 'jumbo_topli';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  cost: number;
  description: string;
  requires?: UpgradeId;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'bamboo_nail',
    name: 'Bamboo Pole + 3" Nail',
    cost: 80,
    description: 'Stand upright to jab & skewer up to 3 cashews at 3.4m reach.'
  },
  {
    id: 'long_nail',
    name: 'Long Kebab Nail',
    cost: 180,
    description: 'Increases nail skewer capacity 3 → 6 and adds +0.6m reach.',
    requires: 'bamboo_nail'
  },
  {
    id: 'woven_topli',
    name: 'Woven Bamboo Topli',
    cost: 150,
    description: 'Replaces tiny paint bucket; increases carry capacity 15 → 60.'
  },
  {
    id: 'konkan_chappals',
    name: 'Sturdy Konkan Chappals',
    cost: 140,
    description: 'Increases walk speed across the laterite orchard by +35%.'
  },
  {
    id: 'spring_flick',
    name: 'Spring-Flick Trigger',
    cost: 260,
    description: 'Auto-flicks full nail stacks straight into your carried or distant bucket (+25% jab speed).',
    requires: 'bamboo_nail'
  },
  {
    id: 'branch_hook',
    name: 'Branch-Shaker Iron Hook',
    cost: 320,
    description: 'Press Q to flip pole and shake tree branches, raining 8–12 ripe cashews.',
    requires: 'bamboo_nail'
  },
  {
    id: 'drying_mat',
    name: 'Sun-Drying Angan Mat',
    cost: 380,
    description: 'Unlocks courtyard drying mat (25s dry time) for 2.25× nut value (₹180/kg).'
  },
  {
    id: 'multi_prong',
    name: 'Multi-Prong Fork Tip',
    cost: 650,
    description: 'Increases nail capacity to 10 and adds slight auto-magnet assist for bondas.',
    requires: 'long_nail'
  },
  {
    id: 'jumbo_topli',
    name: 'Jumbo Cane Topli',
    cost: 420,
    description: 'Expands carry capacity 60 → 150 for sweeping full orchard rows.',
    requires: 'woven_topli'
  }
];

export const DAY_DURATION_SECONDS = 180; // 3-minute day cycle
export const DRY_DURATION_SECONDS = 25;
export const CASHEWS_PER_KG = 10;
export const WET_PRICE_PER_KG = 80;
export const DRIED_PRICE_PER_KG = 180;
export const DEMO_GOAL_RUPEES = 1500;

const SAVE_STORAGE_KEY = 'konkan_kaju_save_v1';

interface SavedData {
  day: number;
  balance: number;
  unlocked: UpgradeId[];
  totalCashewsSkewered: number;
  totalRupeesEarned: number;
  bestSkewerStreak: number;
  upperTerraceUnlocked: boolean;
  endlessMode: boolean;
  tutorialCompleted: boolean;
  tutorialStep: number;
}

export interface SkeweredCashew {
  colorType: CashewColorType;
}

export interface DaySaleSummary {
  day: number;
  wetCount: number;
  driedCount: number;
  wetKg: number;
  driedKg: number;
  totalKg: number;
  wetEarnings: number;
  driedEarnings: number;
  totalEarnings: number;
}

export class GameState {
  public day = 1;
  public dayTime = 0; // 0..DAY_DURATION_SECONDS
  public balance = 0;

  public bucketCount = 0;
  public bucketCashews: CashewColorType[] = [];
  public pendingBucketCount = 0;
  public bucketState: BucketPlacementState = 'carried';
  public placedBucketPos = new THREE.Vector3(0, 0, 0);
  public crateWetCount = 0;

  public matDryingCount = 0;
  public matDryElapsed = 0;
  public matDriedCount = 0;

  public skewered: SkeweredCashew[] = [];
  public isNailClogged = false;
  public toolMode: ToolMode = 'nail';
  public isCrouching = false;
  public isMuted = false;

  public sunsetPromptShown = false;
  public unlocked = new Set<UpgradeId>();

  // Demo Goal & Run Stats
  public totalCashewsSkewered = 0;
  public totalRupeesEarned = 0;
  public bestSkewerStreak = 0;
  public currentSkewerStreak = 0;
  public upperTerraceUnlocked = false;
  public endlessMode = false;

  // Interactive Tutorial State (0..4 active steps, 5 = done)
  public tutorialStep = 0;
  public tutorialPickedCount = 0;
  public tutorialCompleted = false;
  public hasSavedGame = false;

  constructor() {
    this.load();
  }

  public hasUpgrade(id: UpgradeId): boolean {
    return this.unlocked.has(id);
  }

  public get hasBambooStick(): boolean {
    return this.unlocked.has('bamboo_nail');
  }

  public get nailCapacity(): number {
    if (this.unlocked.has('multi_prong')) return 10;
    if (this.unlocked.has('long_nail')) return 6;
    if (this.unlocked.has('bamboo_nail')) return 3;
    return 0;
  }

  public get reachDistance(): number {
    if (!this.hasBambooStick) return 2.2;
    return this.unlocked.has('long_nail') ? 4.0 : 3.4;
  }

  public get carryCapacity(): number {
    if (this.unlocked.has('jumbo_topli')) return 150;
    if (this.unlocked.has('woven_topli')) return 60;
    return 15;
  }

  public get bucketTier(): BucketTier {
    if (this.unlocked.has('jumbo_topli')) return 'jumbo';
    if (this.unlocked.has('woven_topli')) return 'woven';
    return 'paint';
  }

  public get bucketName(): string {
    if (this.unlocked.has('jumbo_topli')) return 'Jumbo Cane Topli';
    if (this.unlocked.has('woven_topli')) return 'Woven Bamboo Topli';
    return 'Paint Bucket';
  }

  public get bucketTossRadius(): number {
    if (this.unlocked.has('jumbo_topli')) return 8.0;
    if (this.unlocked.has('woven_topli')) return 6.5;
    return 4.5;
  }

  public getEffectiveFlickRadius(): number {
    return this.hasAutoFlick ? 16.0 : this.bucketTossRadius + 1.5;
  }

  public get walkSpeedMultiplier(): number {
    return this.unlocked.has('konkan_chappals') ? 1.35 : 1.0;
  }

  public get hasAutoFlick(): boolean {
    return this.unlocked.has('spring_flick');
  }

  public get jabSpeedMultiplier(): number {
    return this.unlocked.has('spring_flick') ? 1.25 : 1.0;
  }

  public get hasBranchHook(): boolean {
    return this.unlocked.has('branch_hook');
  }

  public get hasDryingMat(): boolean {
    return this.unlocked.has('drying_mat');
  }

  public get hasMagnetAssist(): boolean {
    return this.unlocked.has('multi_prong');
  }

  public get dayProgress(): number {
    return Math.min(1, Math.max(0, this.dayTime / DAY_DURATION_SECONDS));
  }

  public get timeOfDayLabel(): string {
    const p = this.dayProgress;
    if (p < 0.34) return 'Morning';
    if (p < 0.72) return 'Afternoon';
    return 'Sunset';
  }

  public get canAcceptInBucket(): boolean {
    return this.bucketCount + this.pendingBucketCount + this.skewered.length < this.carryCapacity;
  }

  public get remainingBucketSpace(): number {
    return Math.max(0, this.carryCapacity - this.bucketCount - this.pendingBucketCount);
  }

  public get matDryProgress(): number {
    if (this.matDryingCount <= 0) return 0;
    return Math.min(1, this.matDryElapsed / DRY_DURATION_SECONDS);
  }

  public get matDryRemainingSeconds(): number {
    if (this.matDryingCount <= 0) return 0;
    return Math.max(0, Math.ceil(DRY_DURATION_SECONDS - this.matDryElapsed));
  }

  public recordSkewer(): void {
    this.totalCashewsSkewered += 1;
    this.currentSkewerStreak += 1;
    if (this.currentSkewerStreak > this.bestSkewerStreak) {
      this.bestSkewerStreak = this.currentSkewerStreak;
    }
  }

  public resetSkewerStreak(): void {
    this.currentSkewerStreak = 0;
  }

  /**
   * Advances tutorial step 0 when picking fallen cashews by hand.
   * Returns true if step 0 just completed.
   */
  public recordBarePick(): boolean {
    if (this.tutorialCompleted || this.tutorialStep !== 0) return false;
    this.tutorialPickedCount = Math.min(5, this.tutorialPickedCount + 1);
    if (this.tutorialPickedCount >= 5) {
      this.tutorialStep = 1;
      this.save();
      return true;
    }
    return false;
  }

  /**
   * Completes final tutorial step (step 4) when player flicks skewered cashews.
   * Returns true if tutorial just finished.
   */
  public recordSkewerFlick(): boolean {
    if (this.tutorialCompleted || this.tutorialStep !== 4) return false;
    this.tutorialStep = 5;
    this.tutorialCompleted = true;
    this.save();
    return true;
  }

  public skipTutorial(): void {
    this.tutorialStep = 5;
    this.tutorialCompleted = true;
    this.save();
  }

  public canBuyUpgrade(def: UpgradeDef): boolean {
    if (this.unlocked.has(def.id)) return false;
    if (def.requires && !this.unlocked.has(def.requires)) return false;
    return this.balance >= def.cost;
  }

  public buyUpgrade(def: UpgradeDef): boolean {
    if (!this.canBuyUpgrade(def)) return false;
    this.balance -= def.cost;
    this.unlocked.add(def.id);
    if (!this.tutorialCompleted && def.id === 'bamboo_nail' && this.tutorialStep <= 3) {
      this.tutorialStep = 4;
    }
    this.save();
    return true;
  }

  /**
   * Advances daylight and sun-drying timers.
   * Returns `{ dryCompletedCount, sunsetJustReached }`.
   */
  public tick(dt: number): { dryCompletedCount: number; sunsetJustReached: boolean } {
    let dryCompletedCount = 0;
    let sunsetJustReached = false;

    if (this.dayTime < DAY_DURATION_SECONDS) {
      this.dayTime = Math.min(DAY_DURATION_SECONDS, this.dayTime + dt);
      if (this.dayTime >= DAY_DURATION_SECONDS && !this.sunsetPromptShown) {
        this.sunsetPromptShown = true;
        sunsetJustReached = true;
      }
    }

    if (this.matDryingCount > 0) {
      this.matDryElapsed += dt;
      if (this.matDryElapsed >= DRY_DURATION_SECONDS) {
        dryCompletedCount = this.matDryingCount;
        this.matDriedCount += this.matDryingCount;
        this.matDryingCount = 0;
        this.matDryElapsed = 0;
      }
    }

    return { dryCompletedCount, sunsetJustReached };
  }

  /**
   * Reserves capacity for cashews currently flying toward the bucket.
   */
  public popSkeweredForFlight(): CashewColorType[] {
    if (this.skewered.length === 0) return [];
    const space = this.remainingBucketSpace;
    if (space <= 0) return [];
    const moved = Math.min(space, this.skewered.length);
    const popped = this.skewered.splice(0, moved).map((s) => s.colorType);
    this.pendingBucketCount += popped.length;
    return popped;
  }

  /**
   * Reserves 1 slot for a bare-hand cashew flying into the bucket.
   */
  public reserveSingleBucketSlot(): boolean {
    if (this.remainingBucketSpace <= 0) return false;
    this.pendingBucketCount += 1;
    return true;
  }

  /**
   * Commits a reserved flying cashew into the physical bucket pile on impact.
   */
  public commitCashewToBucket(colorType: CashewColorType, fromPending = true): boolean {
    if (fromPending && this.pendingBucketCount > 0) {
      this.pendingBucketCount -= 1;
    }
    if (this.bucketCount >= this.carryCapacity) return false;
    this.bucketCount += 1;
    this.bucketCashews.push(colorType);
    return true;
  }

  /**
   * Flicks skewered cashews into the player's carry bucket/topli.
   * Returns the number of cashews transferred.
   */
  public flickSkeweredToBucket(): number {
    if (this.skewered.length === 0) return 0;
    const space = this.remainingBucketSpace;
    if (space <= 0) return 0;
    const moved = Math.min(space, this.skewered.length);
    const popped = this.skewered.splice(0, moved);
    for (const item of popped) {
      this.bucketCashews.push(item.colorType);
    }
    this.bucketCount += moved;
    return moved;
  }

  /**
   * Dumps bucket into Verandah Crate. Returns count dumped.
   */
  public dumpToCrate(): number {
    if (this.skewered.length > 0) {
      const moved = Math.min(this.skewered.length, Math.max(0, this.carryCapacity - this.bucketCount));
      const popped = this.skewered.splice(0, moved);
      for (const item of popped) {
        this.bucketCashews.push(item.colorType);
      }
      this.bucketCount += moved;
    }
    if (this.bucketCount <= 0) return 0;
    const amount = this.bucketCount;
    this.crateWetCount += amount;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    if (!this.tutorialCompleted && this.tutorialStep <= 1) {
      this.tutorialStep = 2;
      this.save();
    }
    return amount;
  }

  /**
   * Dumps bucket onto the Sun-Drying Mat. Returns count dumped.
   */
  public dumpToMat(): number {
    if (!this.hasDryingMat) return 0;
    if (this.skewered.length > 0) {
      const moved = Math.min(this.skewered.length, Math.max(0, this.carryCapacity - this.bucketCount));
      const popped = this.skewered.splice(0, moved);
      for (const item of popped) {
        this.bucketCashews.push(item.colorType);
      }
      this.bucketCount += moved;
    }
    if (this.bucketCount <= 0) return 0;

    const amount = this.bucketCount;
    if (this.matDryingCount > 0) {
      this.matDryElapsed =
        (this.matDryElapsed * this.matDryingCount) / (this.matDryingCount + amount);
    } else {
      this.matDryElapsed = 0;
    }
    this.matDryingCount += amount;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    return amount;
  }

  /**
   * Weighs and sells all harvested cashews at the Evening Kanta Scale.
   */
  public settleEveningSale(): DaySaleSummary {
    const leftoverSkewered = this.skewered.length;
    this.skewered = [];
    const leftoverBucket = this.bucketCount + this.pendingBucketCount;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    const partialMat = this.matDryingCount;
    this.matDryingCount = 0;
    this.matDryElapsed = 0;

    const wetCount = this.crateWetCount + leftoverBucket + leftoverSkewered + partialMat;
    const driedCount = this.matDriedCount;

    this.crateWetCount = 0;
    this.matDriedCount = 0;

    const wetKg = wetCount / CASHEWS_PER_KG;
    const driedKg = driedCount / CASHEWS_PER_KG;
    const totalKg = wetKg + driedKg;

    const wetEarnings = Math.round(wetKg * WET_PRICE_PER_KG);
    const driedEarnings = Math.round(driedKg * DRIED_PRICE_PER_KG);
    // Ensure a new player completing the Day 1 tutorial sale with 5 cashews reaches ₹80 for the Bamboo Pole
    const tutorialStipend =
      !this.tutorialCompleted && this.tutorialStep === 2 && wetEarnings + driedEarnings > 0 && wetEarnings + driedEarnings < 80
        ? 80 - (wetEarnings + driedEarnings)
        : 0;
    const totalEarnings = wetEarnings + driedEarnings + tutorialStipend;

    this.balance += totalEarnings;
    this.totalRupeesEarned += totalEarnings;

    if (!this.tutorialCompleted && this.tutorialStep === 2 && totalEarnings > 0) {
      this.tutorialStep = this.hasBambooStick ? 4 : 3;
      this.save();
    }

    return {
      day: this.day,
      wetCount,
      driedCount,
      wetKg,
      driedKg,
      totalKg,
      wetEarnings: wetEarnings + tutorialStipend,
      driedEarnings,
      totalEarnings
    };
  }

  public startNextMorning(): void {
    this.day += 1;
    this.dayTime = 0;
    this.sunsetPromptShown = false;
    this.isNailClogged = false;
    this.bucketState = 'carried';
    this.placedBucketPos.set(0, 0, 0);
    this.save();
  }

  public unlockUpperTerrace(): boolean {
    if (this.balance < DEMO_GOAL_RUPEES) return false;
    this.upperTerraceUnlocked = true;
    this.save();
    return true;
  }

  public enableEndlessMode(): void {
    this.endlessMode = true;
    this.save();
  }

  public save(): void {
    try {
      const payload: SavedData = {
        day: this.day,
        balance: this.balance,
        unlocked: Array.from(this.unlocked),
        totalCashewsSkewered: this.totalCashewsSkewered,
        totalRupeesEarned: this.totalRupeesEarned,
        bestSkewerStreak: this.bestSkewerStreak,
        upperTerraceUnlocked: this.upperTerraceUnlocked,
        endlessMode: this.endlessMode,
        tutorialCompleted: this.tutorialCompleted,
        tutorialStep: this.tutorialStep
      };
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      this.hasSavedGame = true;
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  public load(): void {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) {
        this.hasSavedGame = false;
        return;
      }
      this.hasSavedGame = true;
      const data = JSON.parse(raw) as Partial<SavedData>;
      if (typeof data.day === 'number' && data.day >= 1) this.day = data.day;
      if (typeof data.balance === 'number' && data.balance >= 0) this.balance = data.balance;
      if (Array.isArray(data.unlocked)) {
        this.unlocked = new Set(data.unlocked);
      }
      if (typeof data.totalCashewsSkewered === 'number') {
        this.totalCashewsSkewered = data.totalCashewsSkewered;
      }
      if (typeof data.totalRupeesEarned === 'number') {
        this.totalRupeesEarned = data.totalRupeesEarned;
      }
      if (typeof data.bestSkewerStreak === 'number') {
        this.bestSkewerStreak = data.bestSkewerStreak;
      }
      if (typeof data.upperTerraceUnlocked === 'boolean') {
        this.upperTerraceUnlocked = data.upperTerraceUnlocked;
      }
      if (typeof data.endlessMode === 'boolean') {
        this.endlessMode = data.endlessMode;
      }
      if (typeof data.tutorialCompleted === 'boolean') {
        this.tutorialCompleted = data.tutorialCompleted;
      }
      if (typeof data.tutorialStep === 'number') {
        this.tutorialStep = data.tutorialStep;
      }
      this.bucketState = 'carried';
      this.placedBucketPos.set(0, 0, 0);
      this.bucketCount = 0;
      this.bucketCashews = [];
      this.pendingBucketCount = 0;
    } catch {
      this.hasSavedGame = false;
    }
  }

  public resetSave(): void {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {}
    this.hasSavedGame = false;
    this.day = 1;
    this.dayTime = 0;
    this.balance = 0;
    this.bucketCount = 0;
    this.bucketCashews = [];
    this.pendingBucketCount = 0;
    this.bucketState = 'carried';
    this.placedBucketPos.set(0, 0, 0);
    this.crateWetCount = 0;
    this.matDryingCount = 0;
    this.matDryElapsed = 0;
    this.matDriedCount = 0;
    this.skewered = [];
    this.isNailClogged = false;
    this.toolMode = 'nail';
    this.isCrouching = false;
    this.sunsetPromptShown = false;
    this.unlocked.clear();
    this.totalCashewsSkewered = 0;
    this.totalRupeesEarned = 0;
    this.bestSkewerStreak = 0;
    this.currentSkewerStreak = 0;
    this.upperTerraceUnlocked = false;
    this.endlessMode = false;
    this.tutorialStep = 0;
    this.tutorialPickedCount = 0;
    this.tutorialCompleted = false;
  }
}
