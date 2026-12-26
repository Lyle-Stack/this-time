export interface Env {
  /** Where Trailbase answers */
  API_ORIGIN: string;
  LINE_API: string;
  /** Known to this Worker and Trailbase only */
  BRIDGE_SECRET: string;
}
