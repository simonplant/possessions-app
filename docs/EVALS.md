# Evals

One row per run. Results in `evals/results/`. A number always reports with its n.

| Seam                                      | Model             | Split | Trials | Cases | Metric       | Value                       | n   | Cost (USD) | Commit  |
| ----------------------------------------- | ----------------- | ----- | ------ | ----- | ------------ | --------------------------- | --- | ---------- | ------- |
| Agent tasks over MCP HTTP (`evals/agent`) | claude-sonnet-5-5 | all   | 3      | 12    | tasks passed | 36/36 (mean 2.6 tool calls) | 36  | 1.59       | 35cc507 |
| Agent tasks over MCP HTTP (`evals/agent`) | claude-opus-5-5   | all   | 3      | 12    | tasks passed | 36/36 (mean 3.0 tool calls) | 36  | 3.42       | 35cc507 |

Pending owner inputs: ChatGPT and Gemini runs need their API keys; `analyze_photo` accuracy needs owner-labelled photos.
