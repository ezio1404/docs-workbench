# Production environment — real AWS, production-grade

terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  # Remote state — required for production
  # backend "s3" {
  #   bucket = "my-terraform-state"
  #   key    = "prod/terraform.tfstate"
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
  default = "prod"
}

# Reuse modules — same as stg but with production sizing
# module "networking" {
#   source      = "../../modules/networking"
#   environment = var.environment
# }

# module "compute" {
#   source      = "../../modules/compute"
#   environment = var.environment
# }

# Add your resources below
