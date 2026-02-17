# Variables are declared in main.tf; this file can hold additional ones
# or be used for variable descriptions only.

variable "firestore_database_id" {
  type        = string
  default     = "(default)"
  description = "Firestore database ID"
}

variable "min_instances" {
  type        = number
  default     = 1
  description = "Cloud Run min instances (avoid cold start)"
}

variable "max_instances" {
  type        = number
  default     = 5
  description = "Cloud Run max instances"
}

variable "cpu" {
  type        = string
  default     = "2"
  description = "Cloud Run CPU count"
}

variable "memory" {
  type        = string
  default     = "1Gi"
  description = "Cloud Run memory"
}

variable "request_timeout" {
  type        = number
  default     = 3600
  description = "Request timeout in seconds (WebSocket sessions)"
}

variable "concurrency" {
  type        = number
  default     = 10
  description = "Max concurrent requests per instance"
}
