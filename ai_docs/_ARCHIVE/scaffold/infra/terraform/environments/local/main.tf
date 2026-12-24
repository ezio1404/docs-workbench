# Local environment — points to LocalStack (no real AWS needed)
# Run LocalStack first: docker compose up localstack

terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region                      = "us-east-1"
  access_key                  = "mock"
  secret_key                  = "mock"
  skip_credentials_validation = true
  skip_metadata_api_check     = true
  skip_requesting_account_id  = true

  endpoints {
    s3       = "http://localhost:4566"
    sqs      = "http://localhost:4566"
    dynamodb = "http://localhost:4566"
    lambda   = "http://localhost:4566"
    iam      = "http://localhost:4566"
  }
}

# Example: S3 bucket (replace with your actual resources)
resource "aws_s3_bucket" "app_bucket" {
  bucket = "app-bucket-local"
}

# Add your resources below — same as stg/prod but pointing to LocalStack
