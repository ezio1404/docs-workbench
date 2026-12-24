# Staging environment — real AWS, non-production
# Uses same modules as prod but with smaller/cheaper config

terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  # Remote state — use S3 backend in real projects
  # backend "s3" {
  #   bucket = "my-terraform-state"
  #   key    = "stg/terraform.tfstate"
  #   region = "us-east-1"
  # }
}

provider "aws" {
  region = var.aws_region
}

variable "aws_region" {
  default = "us-east-1"
}

variable "environment" {
  default = "stg"
}

# Reuse modules
# module "networking" {
#   source      = "../../modules/networking"
#   environment = var.environment
# }

# module "compute" {
#   source      = "../../modules/compute"
#   environment = var.environment
# }

# Add your resources below
