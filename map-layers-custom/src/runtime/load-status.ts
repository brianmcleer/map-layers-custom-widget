/* How far a list (layers or tables) has got. In its own file so feature modules can read it without importing widget.tsx. */
export enum LoadStatus {
    Pending = 'Pending',
    Fulfilled = 'Fulfilled',
    Rejected = 'Rejected',
}
